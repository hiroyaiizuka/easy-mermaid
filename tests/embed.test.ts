import { describe, expect, it } from 'vitest';
import { planEmbedInsertion } from '../src/core/embed';

const EMBED = '![[X]]';

/** The note after inserting the embed at the cursor. */
function insert(note: string, line: number, ch: number): string {
	const lines = note.split('\n');
	const { from, to, text } = planEmbedInsertion(lines, { line, ch }, EMBED);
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
		expect(insert('> Intro\n> \n> Outro', 1, 2)).toBe('> Intro\n> \n> ![[X]]\n> \n> Outro');
	});
});
