export interface Position {
	line: number;
	ch: number;
}

/** `from`〜`to`（同じ行の中）を `text` で置き換える。 */
export interface Insertion {
	from: Position;
	to: Position;
	text: string;
}

export type RegionKind = 'frontmatter' | 'code' | 'math' | 'comment' | 'html' | 'indented-code' | 'table';

/**
 * 中に図を入れてはいけない範囲。`start` はその最初の文字、`end` は最後の文字の直後。
 * 最初の文字の前は外（範囲の直前に入れてよい）。frontmatter だけは、前に入れると frontmatter でなくなるので中。
 */
export interface Region {
	kind: RegionKind;
	start: Position;
	end: Position;
	/** 閉じずにノートの終わりまで続くなら false。後ろはまだ中なので、前に出す。 */
	closed: boolean;
}

/** 行の頭にある入れ物（引用・リスト項目）の印。 */
export interface LineContainer {
	/** 引用の印（`> > ` など）。新しい行の頭に、そのまま付ける。 */
	quote: string;
	/** 引用の印の後ろに置く空白の数。リスト項目の中身の桁に揃え、項目を続ける。 */
	indent: number;
	/** その行の中身が始まる桁（引用の印・リストの記号・項目の字下げの後ろ）。 */
	contentStart: number;
}

/** ノートの構造の事実。Obsidian の解析結果から作る（`src/editor-structure.ts`）。 */
export interface NoteStructure {
	regions: readonly Region[];
	/** 行ごとの入れ物。無い行は、入れ物の外とみなす。 */
	containers: readonly (LineContainer | undefined)[];
}

const OUTSIDE: LineContainer = { quote: '', indent: 0, contentStart: 0 };

/**
 * カーソル位置に ```mermaid ブロックを入れる場所と文字列を決める。
 * - 入れてはいけない範囲の中なら、その後ろ（閉じていなければ前）に出す。
 * - 行の途中なら空行で挟み、ブロックを独立した段落にする。分けた所の空白は落とす。
 * - 引用・リスト項目の中なら、各行に同じ `>` と項目の字下げを付けて中に残す。
 * - 開いた後にノートが縮んでいても、届く所に寄せる。
 */
export function planInsertion(
	lines: readonly string[],
	cursor: Position,
	structure: NoteStructure,
	block: string,
): Insertion {
	const { at, containerLine } = outsideRegions(structure.regions, clamp(lines, cursor));
	const line = lines[at.line] ?? '';
	// 範囲から出たときは、範囲が始まる行の入れ物に揃える（範囲の中の行には、入れ物の印が付かないことがある）。
	const { quote, indent } = structure.containers[containerLine] ?? OUTSIDE;
	const contentStart = Math.min(structure.containers[at.line]?.contentStart ?? 0, line.length);
	const ch = Math.max(at.ch, contentStart);
	const head = line.slice(contentStart, ch).trimEnd();
	// 中身の頭なら行をそのまま後ろに送り、字下げを残す。行を分けるときは、分けた所の空白を落とす。
	const rest = head ? line.slice(ch).trimStart() : line.slice(contentStart);
	const tail = rest.trim() ? rest : '';
	const from = { line: at.line, ch: contentStart + head.length };
	const prefix = quote + ' '.repeat(indent);
	const newLines = [...(head ? ['', ''] : []), ...block.split('\n'), ...(tail ? ['', ''] : [])];
	const text = newLines
		.map((text, i) => {
			// 最初の行の前には元の行の印がある。足りない分（空行・字下げの浅い行）だけ付ける。
			if (i === 0) return head ? text : prefix.slice(from.ch) + text;
			// 空行には引用の印だけを付け、字下げの空白は残さない。後ろに続く元の行の頭には全部付ける。
			const isTailLine = tail !== '' && i === newLines.length - 1;
			return text === '' && !isTailLine ? quote : prefix + text;
		})
		.join('\n');
	return { from, to: { line: at.line, ch: line.length - tail.length }, text };
}

function clamp(lines: readonly string[], { line, ch }: Position): Position {
	const clampedLine = Math.min(Math.max(line, 0), Math.max(lines.length - 1, 0));
	return { line: clampedLine, ch: Math.min(Math.max(ch, 0), (lines[clampedLine] ?? '').length) };
}

function compare(a: Position, b: Position): number {
	return a.line - b.line || a.ch - b.ch;
}

function contains(region: Region, at: Position): boolean {
	// 閉じていない範囲はノートの終わりまで続くので、最後の文字の後ろも中。
	return compare(region.start, at) < (region.kind === 'frontmatter' ? 1 : 0) && compare(at, region.end) < (region.closed ? 0 : 1);
}

/**
 * いちばん外側の範囲で決める。閉じた範囲なら後ろ、閉じていなければ前（後ろはノートの終わりまで中）。
 * 出た所が、重なっている別の範囲の中なら、そこからも出る。一度前に出たら、後は前にだけ出る（行き来しない）。
 */
function outsideRegions(regions: readonly Region[], cursor: Position): { at: Position; containerLine: number; left: Region | null } {
	let at = cursor;
	let left: Region | null = null;
	let containerLine = cursor.line;
	let backward = false;
	for (let moves = 0; moves <= regions.length * 2; moves++) {
		const outer = regions
			.filter((region) => contains(region, at))
			.reduce<Region | null>((outer, region) => (outer && compare(outer.start, region.start) <= 0 ? outer : region), null);
		if (!outer) break;
		// 知らせるのは、カーソルのいた範囲か、前に出始めた閉じていない範囲（その後に出た範囲は、途中で通っただけ）。
		if (!backward && (left === null || !outer.closed)) left = outer;
		containerLine = outer.start.line;
		backward ||= !outer.closed;
		at = backward ? outer.start : outer.end;
	}
	return { at, containerLine, left };
}

/** カーソルが入れてはいけない範囲の中にあるとき、planInsertion が出た範囲。閉じていればその後ろに、閉じていなければその前に入れた。外なら null。 */
export function escapedRegion(lines: readonly string[], cursor: Position, structure: NoteStructure): Region | null {
	return outsideRegions(structure.regions, clamp(lines, cursor)).left;
}
