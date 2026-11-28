import type { NoteStructure, Position, Region, RegionKind } from './insertion';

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
 * 入れてはいけない範囲から出したせいで、入れた所がカーソルの行から離れたときに知らせる文。離れていなければ null。
 * 前に出すのは閉じていない範囲から（後ろはノートの終わりまでその中）、後ろに出すのは閉じた範囲から。
 */
export function movedAwayMessage(structure: NoteStructure, cursor: Position, insertedAt: Position, what: string): string | null {
	if (Math.abs(insertedAt.line - cursor.line) < FAR_LINES) return null;
	const above = insertedAt.line < cursor.line;
	const outer = structure.regions
		.filter((region) => region.start.line <= cursor.line && cursor.line <= region.end.line && region.closed !== above)
		.reduce<Region | null>((outer, region) => (outer && outer.start.line <= region.start.line ? outer : region), null);
	if (!outer) return null;
	const name = NAMES[outer.kind];
	return above
		? `Inserted the ${what} above the unclosed ${name}, because the editor reads the rest of the note as part of it.`
		: `Inserted the ${what} below the ${name} the cursor was in.`;
}
