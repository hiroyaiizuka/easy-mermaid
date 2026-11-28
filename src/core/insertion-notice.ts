import { escapedRegion, type Insertion, type NoteStructure, type Position, type RegionKind } from './insertion';

/** カーソルの行からこれだけ離れた所に入れたら、どこに入れたかを知らせる。 */
const FAR_LINES = 3;

const NAMES: Record<RegionKind, string> = {
	'frontmatter': 'frontmatter',
	'code': 'code block',
	'math': 'math block',
	'comment': '%% comment',
	'html': 'HTML element',
	'indented-code': 'indented code block',
	'table': 'table',
};

/**
 * 入れてはいけない範囲から出したせいで、`block` の入った行がカーソルの行から離れたときに知らせる文。離れていなければ null。
 * `insertion` は、同じ `lines`・`cursor`・`structure` で planInsertion（か planEmbedInsertion）が返した物。
 */
export function movedAwayMessage(
	lines: readonly string[],
	cursor: Position,
	structure: NoteStructure,
	insertion: Insertion,
	block: string,
	what: string,
): string | null {
	// 行を分けるときや隣の段落から離すときは、空行の後ろに入る。
	const head = block.split('\n')[0] ?? '';
	const landed = insertion.from.line + Math.max(0, insertion.text.split('\n').findIndex((line) => line.includes(head)));
	if (Math.abs(landed - cursor.line) < FAR_LINES) return null;
	const region = escapedRegion(lines, cursor, structure);
	if (!region) return null;
	const name = NAMES[region.kind];
	// 閉じていない範囲からは前に出る（後ろはノートの終わりまでその中）。閉じた範囲からは後ろに出る。
	return region.closed
		? `Inserted the ${what} below the ${name} the cursor was in.`
		: `Inserted the ${what} above the unclosed ${name}, because the editor reads the rest of the note as part of it.`;
}
