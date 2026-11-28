export interface Position {
	line: number;
	ch: number;
}

export interface Insertion {
	at: Position;
	text: string;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const QUOTE_PREFIX = /^(?:[ \t]*>[ \t]?)+/;

/**
 * カーソル位置に ```mermaid ブロックを入れる場所と文字列を決める。
 * - 行の途中なら空行で挟み、ブロックを独立した段落にする。
 * - 別のコードブロックの中なら、そのブロックを壊さないよう閉じるフェンスの後ろに出す。
 * - 引用・コールアウトの中なら、各行に同じ `>` を付けて中に残す。
 * - 開いた後にノートが縮んでいても、届く所に寄せる。
 */
export function planInsertion(lines: readonly string[], cursor: Position, block: string): Insertion {
	const at = outsideCodeBlock(lines, clamp(lines, cursor));
	const line = lines[at.line] ?? '';
	const prefix = line.match(QUOTE_PREFIX)?.[0] ?? '';
	const ch = Math.max(at.ch, prefix.length);
	const before = line.slice(prefix.length, ch) ? '\n\n' : '';
	const after = line.slice(ch) ? '\n\n' : '';
	const text = `${before}${block}${after}`.replace(/\n/g, `\n${prefix}`);
	return { at: { line: at.line, ch }, text };
}

function clamp(lines: readonly string[], { line, ch }: Position): Position {
	const clampedLine = Math.min(Math.max(line, 0), Math.max(lines.length - 1, 0));
	return { line: clampedLine, ch: Math.min(Math.max(ch, 0), (lines[clampedLine] ?? '').length) };
}

function endOf(lines: readonly string[], line: number): Position {
	return { line, ch: (lines[line] ?? '').length };
}

/** カーソルがコードブロックの中（開くフェンスの行を含む）なら、閉じるフェンスの行末を返す。 */
function outsideCodeBlock(lines: readonly string[], cursor: Position): Position {
	let open: string | null = null;
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? '';
		if (open === null) {
			if (i > cursor.line) return cursor;
			open = line.match(FENCE)?.[1] ?? null;
		} else if (closes(line, open)) {
			if (i >= cursor.line) return endOf(lines, i);
			open = null;
		}
	}
	return open === null ? cursor : endOf(lines, lines.length - 1);
}

function closes(line: string, open: string): boolean {
	const fence = line.match(FENCE)?.[1];
	return fence !== undefined
		&& fence[0] === open[0]
		&& fence.length >= open.length
		&& line.trim() === fence;
}
