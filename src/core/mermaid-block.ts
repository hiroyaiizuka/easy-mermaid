import type { NoteStructure, Region } from './insertion';

/** ノートの最上位にある ```mermaid ブロック（Obsidian が図として描く物）。 */
export interface MermaidBlock {
	/** 開くフェンスの行。 */
	start: number;
	/** 閉じるフェンスの行。 */
	end: number;
	/** フェンスの間の Mermaid テキスト。 */
	source: string;
	/** `start`〜`end` の行（フェンスを含む）。書き換える前に確かめ直すために持つ。 */
	lines: string[];
}

/**
 * カーソルの所に切り出せるブロックが無い理由。
 * - `outside`：コードブロックの外。
 * - `code`：Mermaid でないコードブロックの中（別の言語、字下げのコード、その中に書かれた ```mermaid の例）。
 * - `container`：引用・コールアウト・リスト項目の中のブロック。
 * - `unclosed`：閉じるフェンスの無い ```mermaid ブロック。
 * - `comment`：Obsidian のコメント（`%%`〜`%%`）の中。閲覧モードでは描かれないので切り出さない（Live Preview は描く）。
 * - `other-block`：frontmatter・数式のブロック・HTML のブロックの中か、閉じていない数式・HTML の要素の後ろ。エディタはその中をコードブロックと読まない。
 */
export type MissingReason = 'outside' | 'code' | 'container' | 'unclosed' | 'comment' | 'other-block';

export interface Replacement {
	from: { line: number; ch: number };
	to: { line: number; ch: number };
	text: string;
}

export type BlockLookup = { found: true; block: MermaidBlock } | { found: false; reason: MissingReason };

const FENCE = /^(?:`{3,}|~{3,})(.*)$/;

/**
 * `cursorLine` を含む最上位の ```mermaid ブロックか、無い理由。
 * ブロックの範囲と入れ物は、エディタの構文木から読んだ構造の事実（`readStructure`）で決め、行の文字から推さない。
 * 文字を見るのは、開くフェンスの info 文字列だけ。
 */
export function findMermaidBlock(lines: readonly string[], structure: NoteStructure, cursorLine: number): BlockLookup {
	const around = structure.regions.filter((region) => region.start.line <= cursorLine && cursorLine <= region.end.line);
	// 行の途中だけのコメント・数式・HTML（`%%note%%` など）は、その行をブロックの中にしない。
	const spansLines = (region: Region) => region.end.line > region.start.line;
	if (around.some((region) => region.kind === 'comment' && spansLines(region))) return missing('comment');
	const code = around.find((region) => region.kind === 'code' || region.kind === 'indented-code');
	if (!code) {
		// 段落の中で閉じる数式や HTML の要素は、行をまたいでもブロックではない。行の中身の頭（字下げの空白の後ろ）から始まる物と、閉じない物を見る。
		const startsBlock = ({ start }: Region) => (lines[start.line] ?? '').slice(structure.containers[start.line]?.contentStart ?? 0, start.ch).trim() === '';
		const inOther = around.some((region) => region.kind === 'frontmatter'
			|| ((region.kind === 'math' || region.kind === 'html') && spansLines(region) && (startsBlock(region) || !region.closed)));
		return missing(inOther ? 'other-block' : 'outside');
	}
	if (code.kind !== 'code' || !isMermaidFence((lines[code.start.line] ?? '').slice(code.start.ch))) return missing('code');
	if (!isTopLevel(structure, code.start.line)) return missing('container');
	if (!code.closed) return missing('unclosed');
	const blockLines = lines.slice(code.start.line, code.end.line + 1);
	return {
		found: true,
		block: { start: code.start.line, end: code.end.line, source: blockLines.slice(1, -1).join('\n'), lines: blockLines },
	};
}

/** `block` が `lines` の同じ行に同じ本文のまま、最上位の Mermaid ブロックとして残っているか。`structure` は今の `lines` から読んだ物。 */
export function isSameBlock(lines: readonly string[], structure: NoteStructure, block: MermaidBlock): boolean {
	const again = findMermaidBlock(lines, structure, block.start);
	return again.found
		&& again.block.start === block.start
		&& again.block.end === block.end
		&& again.block.lines.every((line, i) => line === block.lines[i]);
}

/**
 * 部品ノートの中身から、最初の ```mermaid ブロック（フェンスを含み、末尾に改行）。無いか閉じていなければ null。
 * 部品ノートはこのプラグインが書く形（最上位のフェンス、`toPartNoteBody`）なので、エディタの構文木を使わずに行で読む。
 * フェンスは字下げ 3 つまで。閉じるフェンスは、開きと同じ記号で同じ長さ以上の、それだけの行。ほかのコードブロックの中は飛ばす。
 */
export function firstMermaidBlock(text: string): string | null {
	return locateFirstMermaidBlock(text)?.block ?? null;
}

/** firstMermaidBlock と、フェンスの間の Mermaid テキストと、開くフェンスの行（0 始まり。改行は `\r\n` も 1 つと数える）。 */
export function locateFirstMermaidBlock(text: string): { block: string; source: string; start: number } | null {
	// 先頭の BOM（Windows のエディタが付ける）は、文字として読まない。
	const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
	const fenceOf = (line: string) => line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
	for (let start = 0; start < lines.length; start++) {
		const line = lines[start] ?? '';
		const open = fenceOf(line);
		if (!open) continue;
		const closes = (candidate: string) => {
			const bare = candidate.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/)?.[1];
			return bare !== undefined && bare.length >= open.length && bare[0] === open[0];
		};
		const end = lines.findIndex((candidate, i) => i > start && closes(candidate));
		if (isMermaidFence(line.trimStart())) {
			return end === -1 ? null : { block: `${lines.slice(start, end + 1).join('\n')}\n`, source: lines.slice(start + 1, end).join('\n'), start };
		}
		if (end === -1) return null;
		start = end;
	}
	return null;
}

/** 部品ノートの中身から、最初の ```mermaid ブロックのフェンスの間の Mermaid テキスト。無いか閉じていなければ null。 */
export function firstMermaidSource(text: string): string | null {
	return locateFirstMermaidBlock(text)?.source ?? null;
}

/** 中身の行頭のどのバッククォートの並びより長いフェンス（3 つ以上）。部品ノートと ```mermaid ブロックを書くときに使う。 */
export function fenceFor(source: string): string {
	const longest = Math.max(0, ...source.split('\n').map((line) => line.match(/^\s*(`+)/)?.[1]?.length ?? 0));
	return '`'.repeat(Math.max(3, longest + 1));
}

/** 部品ノートの本文。ブロックだけで、フェンスは本文の行頭のどのバッククォートの並びより長くする。 */
export function toPartNoteBody(source: string): string {
	const fence = fenceFor(source);
	return `${fence}mermaid\n${source ? `${source}\n` : ''}${fence}\n`;
}

/** ブロックを埋め込みに置き換える範囲と文字列。前後の行に文字があれば空行で挟み、埋め込みを独立した段落にする。 */
export function embedReplacement(lines: readonly string[], block: MermaidBlock, embed: string): Replacement {
	const before = block.start > 0 && (lines[block.start - 1] ?? '').trim() !== '';
	const after = (lines[block.end + 1] ?? '').trim() !== '';
	return {
		from: { line: block.start, ch: 0 },
		to: { line: block.end, ch: (lines[block.end] ?? '').length },
		text: `${before ? '\n' : ''}${embed}${after ? '\n' : ''}`,
	};
}

/**
 * ブロックの本文を `source` に置き換える範囲と文字列。フェンスの行（`~~~` や info 文字列も）は同じ文字のまま書き戻し、前後の行には触らない。
 */
export function blockReplacement(block: MermaidBlock, source: string): Replacement {
	const open = block.lines[0] ?? '';
	const close = block.lines[block.lines.length - 1] ?? '';
	return { from: { line: block.start, ch: 0 }, to: { line: block.end, ch: close.length }, text: `${open}\n${source}\n${close}` };
}

/** カーソルのブロックにしようとしたこと。知らせる文の動詞になる。 */
export type BlockAction = 'extract' | 'edit' | 'send' | 'send-to-excalidraw';

const VERBS: Record<BlockAction, { doIt: string; done: string }> = {
	'extract': { doIt: 'extract it', done: 'extracted' },
	'edit': { doIt: 'edit it', done: 'edited' },
	'send': { doIt: 'send it to a canvas', done: 'sent to a canvas' },
	'send-to-excalidraw': { doIt: 'send it to Excalidraw', done: 'sent to Excalidraw' },
};

/** カーソルの所にブロックが無いときに知らせる文。 */
export function missingBlockMessage(reason: MissingReason, action: BlockAction): string {
	const { doIt, done } = VERBS[action];
	switch (reason) {
		case 'outside': return `Put the cursor inside a \`\`\`mermaid block to ${doIt}.`;
		case 'code': return 'The cursor is in a code block that is not a Mermaid diagram. Nothing was changed.';
		case 'container': return `Mermaid blocks inside a quote, callout, or list can't be ${done}. Nothing was changed.`;
		case 'unclosed': return `This \`\`\`mermaid block has no closing fence. Close it, then ${doIt}.`;
		case 'comment': return 'The cursor is inside a %% comment, which reading view doesn\'t draw. Nothing was changed.';
		case 'other-block': return 'The editor reads this part of the note as frontmatter, math, or HTML (an unclosed one runs to the end of the note), not as a ```mermaid block. Nothing was changed.';
	}
}

function missing(reason: MissingReason): BlockLookup {
	return { found: false, reason };
}

/** 開くフェンスの行が、引用・コールアウト・リスト項目の外にあるか。 */
function isTopLevel(structure: NoteStructure, line: number): boolean {
	const container = structure.containers[line];
	return !container || (container.quote === '' && container.indent === 0);
}

/** フェンスの記号の後ろの info 文字列の最初の語が `mermaid` か（大文字と小文字は区別する）。 */
function isMermaidFence(fence: string): boolean {
	return fence.match(FENCE)?.[1]?.trim().split(/\s+/)[0] === 'mermaid';
}
