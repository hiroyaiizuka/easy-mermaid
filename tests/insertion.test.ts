import { describe, expect, it } from 'vitest';
import { planInsertion } from '../src/core/insertion';

const BLOCK = '```mermaid\nflowchart TB\n```';

const plan = (note: string, line: number, ch: number) => planInsertion(note.split('\n'), { line, ch }, BLOCK);

describe('planInsertion', () => {
	it('inserts the block as is on an empty line', () => {
		expect(plan('', 0, 0)).toEqual({ at: { line: 0, ch: 0 }, text: BLOCK });
	});

	it('starts a new paragraph when text comes before the cursor', () => {
		expect(plan('Hello', 0, 5)).toEqual({ at: { line: 0, ch: 5 }, text: `\n\n${BLOCK}` });
	});

	it('ends the paragraph when text comes after the cursor', () => {
		expect(plan('Hello', 0, 0)).toEqual({ at: { line: 0, ch: 0 }, text: `${BLOCK}\n\n` });
	});

	it('splits the line when the cursor is in the middle', () => {
		expect(plan('Hello world', 0, 5)).toEqual({ at: { line: 0, ch: 5 }, text: `\n\n${BLOCK}\n\n` });
	});

	it('moves out of a fenced code block to after its closing fence', () => {
		const note = 'Intro\n```js\nconst a = 1;\n```\nOutro';
		expect(plan(note, 2, 5)).toEqual({ at: { line: 3, ch: 3 }, text: `\n\n${BLOCK}` });
		expect(plan(note, 1, 0), 'on the opening fence').toEqual({ at: { line: 3, ch: 3 }, text: `\n\n${BLOCK}` });
	});

	it('only closes a fence with the same character and at least the same length', () => {
		const note = '````md\n```\n~~~\n````\n';
		expect(plan(note, 1, 0)).toEqual({ at: { line: 3, ch: 4 }, text: `\n\n${BLOCK}` });
		expect(plan('~~~\n```\n~~~', 1, 0)).toEqual({ at: { line: 2, ch: 3 }, text: `\n\n${BLOCK}` });
	});

	it('goes to the end of the note when the code block is never closed', () => {
		expect(plan('```\ncode\nmore', 1, 2)).toEqual({ at: { line: 2, ch: 4 }, text: `\n\n${BLOCK}` });
	});

	it('leaves the cursor where it is after a closed code block', () => {
		expect(plan('```\ncode\n```\n', 3, 0)).toEqual({ at: { line: 3, ch: 0 }, text: BLOCK });
	});

	it('keeps the block inside a quote or callout', () => {
		expect(plan('> Hello', 0, 7)).toEqual({
			at: { line: 0, ch: 7 },
			text: '\n> \n> ```mermaid\n> flowchart TB\n> ```',
		});
		expect(plan('> [!note]\n> ', 1, 2)).toEqual({
			at: { line: 1, ch: 2 },
			text: '```mermaid\n> flowchart TB\n> ```',
		});
		expect(plan('> Hello', 0, 0), 'cursor before the quote marker').toEqual({
			at: { line: 0, ch: 2 },
			text: '```mermaid\n> flowchart TB\n> ```\n> \n> ',
		});
	});

	it('clamps a cursor the note no longer reaches', () => {
		expect(plan('One\nTwo', 9, 9)).toEqual({ at: { line: 1, ch: 3 }, text: `\n\n${BLOCK}` });
		expect(plan('One', 0, 9)).toEqual({ at: { line: 0, ch: 3 }, text: `\n\n${BLOCK}` });
	});
});
