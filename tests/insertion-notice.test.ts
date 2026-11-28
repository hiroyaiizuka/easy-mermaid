import { describe, expect, it } from 'vitest';
import type { NoteStructure, Region, RegionKind } from '../src/core/insertion';
import { movedAwayMessage } from '../src/core/insertion-notice';

const region = (kind: RegionKind, start: number, end: number, closed: boolean): Region => ({
	kind,
	start: { line: start, ch: 0 },
	end: { line: end, ch: 0 },
	closed,
});
const structure = (...regions: Region[]): NoteStructure => ({ regions, containers: [] });
const message = (note: NoteStructure, cursorLine: number, insertedLine: number) =>
	movedAwayMessage(note, { line: cursorLine, ch: 0 }, { line: insertedLine, ch: 0 }, 'diagram');

describe('movedAwayMessage', () => {
	it('says nothing when the insertion stays within two lines of the cursor', () => {
		expect(message(structure(), 5, 5)).toBeNull();
		expect(message(structure(region('code', 3, 6, true)), 5, 7)).toBeNull();
		expect(message(structure(region('html', 3, 9, false)), 5, 3)).toBeNull();
	});

	it('names the unclosed region it went above', () => {
		expect(message(structure(region('frontmatter', 0, 20, false)), 12, 0)).toBe(
			'Inserted the diagram above the unclosed frontmatter, because the editor reads the rest of the note as part of it.',
		);
		expect(message(structure(region('html', 2, 20, false), region('code', 4, 8, true)), 6, 2), 'the outer one').toBe(
			'Inserted the diagram above the unclosed HTML element, because the editor reads the rest of the note as part of it.',
		);
	});

	it('names the closed region it went below', () => {
		expect(message(structure(region('code', 2, 30, true)), 3, 30)).toBe('Inserted the diagram below the code block the cursor was in.');
	});

	it('says nothing when the cursor was in no region', () => {
		expect(message(structure(region('code', 0, 2, true)), 10, 20)).toBeNull();
	});
});
