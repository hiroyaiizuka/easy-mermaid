import type { LineContainer, NoteStructure, Position, Region } from './insertion';

/** Obsidian の Markdown パーサーが行に付けた印。構文木のノード名を `_` で分けた CSS の class と、行の中の桁。 */
export interface Token {
	classes: readonly string[];
	from: number;
	to: number;
}

export type LineTokens = readonly Token[];

/** 引用の中身を、同じパーサーにかけ直す。Obsidian のエディタは引用の中を解析しないため。 */
export type ParseMarkdown = (lines: readonly string[]) => LineTokens[];

/**
 * 開きと閉じの印で囲まれる範囲。閉じの印が来なければ、ノートの終わりまで続く（エディタもそう描く）。
 * 段落の中の閉じない `<div>` でも、エディタはその後ろを HTML として読み、コードブロックにも印を付けない。
 * 後ろの構造が分からないので、その前に出す。
 */
const PAIRS = [
	// コードブロックの開きの印は行全体（リストの字下げも含む）に付く。始まりはフェンスの印の所にする。
	{ kind: 'code', begin: 'HyperMD-codeblock-begin', end: 'HyperMD-codeblock-end', startAt: 'formatting-code-block' },
	{ kind: 'math', begin: 'formatting-math-begin', end: 'formatting-math-end', startAt: null },
	{ kind: 'comment', begin: 'comment-start', end: 'comment-end', startAt: null },
	{ kind: 'html', begin: 'hmd-html-begin', end: 'hmd-html-end', startAt: null },
] as const;

/** 印の付いた行が続く間が 1 つの範囲になるもの。字下げのコードは、間の空行もコードの中。 */
const LINE_RUNS = [
	{ kind: 'indented-code', name: 'hmd-indented-code', acrossBlankLines: true },
	{ kind: 'table', name: 'HyperMD-table-row', acrossBlankLines: false },
] as const;

const LIST_LEVEL = /^HyperMD-list-line-(\d+)$/;

const has = (token: Token, name: string) => token.classes.includes(name);
const lineHas = (tokens: LineTokens | undefined, name: string) => tokens?.some((token) => has(token, name)) ?? false;
const endOf = (lines: readonly string[], line: number): Position => ({ line, ch: (lines[line] ?? '').length });
const indexes = (lines: readonly string[], keep: (line: number) => boolean) => lines.map((_, i) => i).filter(keep);
const isBlank = (text: string | undefined) => (text ?? '').trim() === '';

/**
 * パーサーの印から、図を入れてはいけない範囲と、行ごとの入れ物（引用・リスト項目）を読む。
 * 行の文字から Markdown の構造は推さない。文字を見るのは、印の中の `>` の位置と、行頭の空白の幅だけ。
 */
export function readStructure(lines: readonly string[], tokens: readonly LineTokens[], parse: ParseMarkdown): NoteStructure {
	const isMarkedQuote = (line: number) => lineHas(tokens[line], 'HyperMD-quote');
	// エディタは、リスト項目の 1 行目から始まる引用に印を付けない（2 行目からは付ける）。
	// 次の行の引用の印が、この項目の中身の桁から始まっていれば、この行も同じ引用の頭として読む（コメントの中の項目は除く）。
	const quoteHeads = lines.map((text, line) => {
		const item = itemMarker(tokens[line]);
		const next = tokens[line + 1]?.find((token) => has(token, 'formatting-quote'));
		return item !== undefined && next?.from === item.to && isMarkedQuote(line + 1) && text[item.to] === '>';
	});
	const opensQuoteInItem = (line: number) => quoteHeads[line] ?? false;
	const isQuote = (line: number) => isMarkedQuote(line) || opensQuoteInItem(line);
	const plain = indexes(lines, (line) => !isQuote(line));
	const regions = [
		...pairedRegions(lines, tokens, plain),
		...lineRunRegions(lines, tokens, plain),
		...frontmatter(lines, tokens),
	];
	// 範囲の 2 行目から先にはリストの印が付かないことがある（数式・コメント）。リストの読み取りからは外す。
	const covered = lines.map(() => false);
	for (const { start, end } of regions) covered.fill(true, start.line + 1, end.line + 1);
	// 項目の 1 行目から始まる引用の行も、項目の中身の桁を決めるので、リストの読み取りには入れる（入れ物は下の引用で上書きする）。
	const listLines = indexes(lines, (line) => !isMarkedQuote(line) && !covered[line]);
	const containers = listContainers(lines, tokens, listLines);
	// 項目の 1 行目から始まる引用は、すぐ上の別の引用とはつなげない（リスト項目が上の引用を閉じる）。
	const quoteRuns = runs(indexes(lines, isQuote)).flatMap(([first, last]) => {
		const heads = [first];
		for (let line = first + 1; line <= last; line++) if (opensQuoteInItem(line)) heads.push(line);
		return heads.map((head, i): [number, number] => [head, (heads[i + 1] ?? last + 1) - 1]);
	});
	for (const [first, last] of quoteRuns) {
		readQuote(lines.slice(first, last + 1), tokens.slice(first, last + 1), quoteHeads.slice(first, last + 1), parse, first, regions, containers);
	}
	return { regions, containers };
}

/** 種類ごとに別に読む。ある種類が開いたままでも、ほかの種類の開きを見落とさない。 */
function pairedRegions(lines: readonly string[], tokens: readonly LineTokens[], plain: readonly number[]): Region[] {
	return PAIRS.flatMap(({ kind, begin, end, startAt }) => {
		const regions: Region[] = [];
		let start: Position | null = null;
		for (const line of plain) {
			for (const token of tokens[line] ?? []) {
				// 字下げのコードやインラインコードの中の `%%` にも、エディタはコメントの開きの印を付ける。描かれ方はコードなので、開きと読まない。
				// 開いたコメントの中では字下げはコードにならないので、同じ印の `%%` も閉じとして読む。
				if (kind === 'comment' && !start && has(token, 'inline-code')) continue;
				// そのせいでエディタの開きと閉じの印は 1 つずれる。コメントは、コードの外の `%%` の印を順に開き・閉じとして読む。
				const closes = kind === 'comment' ? has(token, begin) || has(token, end) : has(token, end);
				const opens = kind === 'comment' ? closes : has(token, begin);
				if (start && closes) {
					regions.push({ kind, start, end: { line, ch: token.to }, closed: true });
					start = null;
				} else if (!start && opens) {
					const marker = startAt === null ? token : tokens[line]?.find((other) => has(other, startAt)) ?? token;
					start = { line, ch: marker.from };
				}
			}
		}
		if (start) regions.push({ kind, start, end: endOf(lines, lines.length - 1), closed: false });
		return regions;
	});
}

function lineRunRegions(lines: readonly string[], tokens: readonly LineTokens[], plain: readonly number[]): Region[] {
	return LINE_RUNS.flatMap(({ kind, name, acrossBlankLines }) => runs(
		plain.filter((line) => lineHas(tokens[line], name)),
		acrossBlankLines ? lines : undefined,
	).map(([first, last]): Region => ({
		kind,
		start: { line: first, ch: 0 },
		end: endOf(lines, last),
		closed: true,
	})));
}

/** frontmatter は 1 行目から続く。閉じの `---` が無ければ、エディタはノートの終わりまで frontmatter として描く。 */
function frontmatter(lines: readonly string[], tokens: readonly LineTokens[]): Region[] {
	// YAML の中の空行には印が付かない。
	const [run] = runs(indexes(lines, (line) => lineHas(tokens[line], 'hmd-frontmatter')), lines);
	if (!run || run[0] !== 0) return [];
	const [, last] = run;
	// 閉じの `---` には `def` が付く（キーは `atom`）。
	const closing = tokens[last]?.[0];
	const closed = last > 0 && closing !== undefined && closing.from === 0 && has(closing, 'def');
	return [{ kind: 'frontmatter', start: { line: 0, ch: 0 }, end: endOf(lines, last), closed }];
}

/** リスト項目の記号（`- ` や `1. `）の印。コメントの中の項目は除く。 */
function itemMarker(tokens: LineTokens | undefined): Token | undefined {
	return tokens?.find((token) => has(token, 'formatting-list') && !has(token, 'comment'));
}

function listLevel(tokens: LineTokens | undefined): number {
	for (const name of tokens?.flatMap((token) => token.classes) ?? []) {
		const level = name.match(LIST_LEVEL)?.[1];
		if (level) return Number(level);
	}
	return 0;
}

/**
 * リスト項目の中身の桁を、項目の印（`- ` や `1. `）の終わりから取る。続きの行と空行は、その桁に揃える。
 * 空行には印が付かないので、次の行が同じリストの中なら、項目の中とみなす。
 */
function listContainers(lines: readonly string[], tokens: readonly LineTokens[], plain: readonly number[]): (LineContainer | undefined)[] {
	const containers: (LineContainer | undefined)[] = lines.map(() => undefined);
	const contentColumns: number[] = [];
	const columnFor = (level: number) => contentColumns[Math.min(level, contentColumns.length) - 1] ?? 0;
	const nextLevels: number[] = [];
	for (let k = plain.length - 1, level = 0; k >= 0; k--) {
		nextLevels[k] = level;
		const line = plain[k] ?? 0;
		if (!isBlank(lines[line])) level = listLevel(tokens[line]);
	}
	for (const [k, line] of plain.entries()) {
		const text = lines[line] ?? '';
		const lineTokens = tokens[line];
		const level = listLevel(lineTokens);
		const marker = lineTokens?.find((token) => has(token, 'formatting-list'));
		if (level > 0 && marker) {
			contentColumns.length = level;
			contentColumns[level - 1] = marker.to;
			containers[line] = { quote: '', indent: marker.to, contentStart: marker.to };
		} else if (level > 0) {
			const indent = columnFor(level);
			containers[line] = { quote: '', indent, contentStart: Math.min(indent, text.length - text.trimStart().length) };
		} else if (isBlank(text)) {
			const nextLevel = nextLevels[k] ?? 0;
			const indent = nextLevel > 0 ? columnFor(nextLevel) : 0;
			if (indent > 0) containers[line] = { quote: '', indent, contentStart: 0 };
		} else {
			contentColumns.length = 0;
		}
	}
	return containers;
}

/** 引用の印を 1 段だけ外した中身を同じパーサーにかけ、その結果を元の行と桁に戻す。入れ子の引用は、中でまた同じことをする。 */
function readQuote(
	lines: readonly string[],
	tokens: readonly LineTokens[],
	/** 項目の 1 行目から始まる引用の行（readStructure の quoteHeads）。入れ物は、エディタの読み方どおりリスト項目のままにする。 */
	heads: readonly boolean[],
	parse: ParseMarkdown,
	first: number,
	regions: Region[],
	containers: (LineContainer | undefined)[],
): void {
	const strips: number[] = [];
	const quotes: string[] = [];
	for (const [k, text] of lines.entries()) {
		const marker = tokens[k]?.find((token) => has(token, 'formatting-quote'));
		// 印の無い `>` が項目の記号の後ろにあれば、項目の 1 行目から始まる引用（readStructure の opensQuoteInItem）。
		const item = heads[k] ? itemMarker(tokens[k]) : undefined;
		// 引用の中で数式が始まると、エディタは続く行の `>` まで数式として読み、印を付けない。引用の行の頭の `>` は印として外す。
		const at = marker ? text.indexOf('>', marker.from) : item ? item.to : (text.match(/^ {0,3}>/)?.[0].length ?? 0) - 1;
		// 印の無い行（引用の続きとして読まれる怠惰な行）は外す物が無い。新しい行には、前の行と同じ印を付ける。
		const strip = at === -1 ? 0 : at + 1 + (/[ \t]/.test(text[at + 1] ?? '') ? 1 : 0);
		strips.push(strip);
		// 新しい行に項目の記号は付けず、その桁を空白にして項目の中に残す（2 行目からの印と同じ形）。
		const head = item ? ' '.repeat(item.to) + text.slice(item.to, strip) : text.slice(0, strip);
		quotes.push(at === -1 ? (quotes[k - 1] ?? '') : head);
	}
	const inner = lines.map((text, k) => text.slice(strips[k]));
	// 中身の頭は、ノートの頭ではない。空行を 1 つ前に置いて解析し、`---` を frontmatter と読ませない。
	const structure = readStructure(inner, parse(['', ...inner]).slice(1), parse);
	const shift = ({ line, ch }: Position): Position => ({ line: first + line, ch: ch + (strips[line] ?? 0) });
	for (const region of structure.regions) {
		regions.push({ ...region, start: shift(region.start), end: shift(region.end) });
	}
	for (const [k, strip] of strips.entries()) {
		if (heads[k]) continue;
		const container = structure.containers[k];
		containers[first + k] = {
			quote: (quotes[k] ?? '') + (container?.quote ?? ''),
			indent: container?.indent ?? 0,
			contentStart: strip + (container?.contentStart ?? 0),
		};
	}
}

/** 昇順の行番号を、続いている所ごとの [最初, 最後] に分ける。`lines` を渡すと、間が空行だけなら続いているとみなす。 */
function runs(sorted: readonly number[], lines?: readonly string[]): [number, number][] {
	const result: [number, number][] = [];
	for (const line of sorted) {
		const current = result[result.length - 1];
		const joins = current && (current[1] === line - 1 || (lines && lines.slice(current[1] + 1, line).every(isBlank)));
		if (current && joins) current[1] = line;
		else result.push([line, line]);
	}
	return result;
}
