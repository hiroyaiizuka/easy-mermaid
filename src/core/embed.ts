import { type Insertion, planInsertion, type Position } from './insertion';

const QUOTE_PREFIX = /^(?:[ \t]*>[ \t]?)+/;

/**
 * カーソル位置に埋め込みを入れる場所と文字列。入れ方は planInsertion と同じ。
 * ```mermaid ブロックと違い、埋め込みは前後の段落とつながると図として描かれないので、
 * 隣の行に文字があれば空行を足して、独立した段落にする。
 */
export function planEmbedInsertion(lines: readonly string[], cursor: Position, embed: string): Insertion {
	const insertion = planInsertion(lines, cursor, embed);
	const { from, to, text } = insertion;
	const line = lines[from.line] ?? '';
	// 行頭に入れるときは、行の頭（引用の `>`）だけが前に残る。足す空行にも同じ頭を付ける。
	const prefix = line.slice(0, from.ch);
	// planInsertion は、同じ行の前に文字が残れば頭に、後ろに残れば末尾に空行を付けている。
	const before = !text.startsWith('\n') && hasText(lines[from.line - 1]);
	const after = to.ch === line.length && hasText(lines[from.line + 1]);
	return {
		...insertion,
		text: `${before ? `\n${prefix}` : ''}${text}${after ? `\n${prefix}` : ''}`,
	};
}

function hasText(line: string | undefined): boolean {
	return line !== undefined && line.replace(QUOTE_PREFIX, '').trim() !== '';
}
