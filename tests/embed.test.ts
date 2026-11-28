import { describe, expect, it } from 'vitest';
import { planEmbedInsertion } from '../src/core/embed';
import type { NoteStructure } from '../src/core/insertion';

const EMBED = '![[X]]';

/** The note after inserting the embed at the cursor. */
function insert(note: string, line: number, ch: number, structure: NoteStructure = { regions: [], containers: [] }): string {
	const lines = note.split('\n');
	const { from, to, text } = planEmbedInsertion(lines, { line, ch }, structure, EMBED);
	const target = lines[from.line] ?? '';
	lines[from.line] = target.slice(0, from.ch) + text + target.slice(to.ch);
	return lines.join('\n');
}

describe('planEmbedInsertion', () => {
	it('splits a line like a block insertion', () => {
		expect(insert('Before after', 0, 6)).toBe('Before\n\n![[X]]\n\nafter');
	});

	it('sets the embed apart on a blank line between paragraphs', () => {
		expect(insert('Intro\n\nOutro', 1, 0)).toBe('Intro\n\n![[X]]\n\nOutro');
	});

	it('sets the embed apart at the start of a line right below text', () => {
		expect(insert('Intro\nHello', 1, 0)).toBe('Intro\n\n![[X]]\n\nHello');
	});

	it('adds nothing when blank lines are already there', () => {
		expect(insert('Intro\n\n\n\nOutro', 2, 0)).toBe('Intro\n\n![[X]]\n\nOutro');
		expect(insert('', 0, 0)).toBe('![[X]]');
	});

	it('keeps the quote prefix on the added blank lines', () => {
		const quote = { quote: '> ', indent: 0, contentStart: 2 };
		const structure = { regions: [], containers: [quote, quote, quote] };
		expect(insert('> Intro\n> \n> Outro', 1, 2, structure)).toBe('> Intro\n> \n> ![[X]]\n> \n> Outro');
	});

	it('takes an empty list item above as no text', () => {
		const structure = { regions: [], containers: [{ quote: '', indent: 2, contentStart: 2 }] };
		expect(insert('- \nHello', 1, 0, structure)).toBe('- \n![[X]]\n\nHello');
	});

	it('adds no list marker to the blank lines it adds in a list item', () => {
		const item = { quote: '', indent: 2, contentStart: 2 };
		const structure = { regions: [], containers: [item, item] };
		expect(insert('- a\n- b', 1, 0, structure)).toBe('- a\n\n- ![[X]]\n\n  b');
	});
});
