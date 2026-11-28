import { type Insertion, type NoteStructure, planInsertion, type Position } from './insertion';

const QUOTE_PREFIX = /^(?:[ \t]*>[ \t]?)+/;

/**
 * カーソル位置に埋め込みを入れる場所と文字列。入れ方は planInsertion と同じ。
 * ```mermaid ブロックと違い、埋め込みは前後の段落とつながると図として描かれないので、
 * 隣の行に文字があれば空行を足して、独立した段落にする。
 */
export function planEmbedInsertion(lines: readonly string[], cursor: Position, structure: NoteStructure, embed: string): Insertion {
	const insertion = planInsertion(lines, cursor, structure, embed);
	const { from, to, text } = insertion;
	const line = lines[from.line] ?? '';
	// 足す空行には、planInsertion と同じく引用の印だけを付ける（リストの記号は付けない）。
	const quote = structure.containers[from.line]?.quote ?? '';
	// planInsertion は、同じ行の前に文字が残れば頭に、後ろに残れば末尾に空行を付けている。
	const before = !text.startsWith('\n') && hasText(lines[from.line - 1]);
	const after = to.ch === line.length && hasText(lines[from.line + 1]);
	const withAfter = `${text}${after ? `\n${quote}` : ''}`;
	if (!before) return { ...insertion, text: withAfter };
	// 前に空行を足すときは行頭から置き換え、行の頭の印（引用の `>` やリストの記号）は埋め込みの行に残す。
	return {
		from: { line: from.line, ch: 0 },
		to,
		text: `${quote}\n${line.slice(0, from.ch)}${withAfter}`,
	};
}

function hasText(line: string | undefined): boolean {
	return line !== undefined && line.replace(QUOTE_PREFIX, '').trim() !== '';
}
