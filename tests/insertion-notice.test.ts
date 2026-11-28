import { describe, expect, it } from 'vitest';
import { planInsertion } from '../src/core/insertion';
import { movedAwayMessage } from '../src/core/insertion-notice';
import { planEmbedInsertion } from '../src/core/embed';
import { recordedStructure } from './recorded-structure';

const BLOCK = '```mermaid\nflowchart TB\n```';

const message = (note: string, line: number) => {
	const lines = note.split('\n');
	const structure = recordedStructure(note);
	const cursor = { line, ch: (lines[line] ?? '').length };
	return movedAwayMessage(lines, cursor, structure, planInsertion(lines, cursor, structure, BLOCK), BLOCK, 'diagram');
};

describe('movedAwayMessage', () => {
	it('says nothing when the block lands within two lines of the cursor', () => {
		expect(message('Text\nmore', 0)).toBeNull();
		expect(message('```js\ncode\n```\nafter', 2)).toBeNull();
	});

	it('names the unclosed region it went above', () => {
		expect(message('---\nnot frontmatter\nmore', 2), 'two lines away').toBeNull();
		expect(message('---\nnot frontmatter\n\na\n\nb', 5)).toBe(
			'Inserted the diagram above the unclosed frontmatter, because the editor reads the rest of the note as part of it.',
		);
		expect(message('text <div>open\n\na\n\nb\n\nc', 6)).toBe(
			'Inserted the diagram above the unclosed HTML element, because the editor reads the rest of the note as part of it.',
		);
	});

	it('counts the blank lines put in before the block', () => {
		// 閉じの `$$` の後ろで行を分けて空行を 2 つ足すので、図はカーソルの 4 行下に入る（置き換える所は 2 行下）。
		expect(message('$$\nx\n\ny\n$$\n\n%%\nc\n\nd\n%%\nafter', 2)).toBe('Inserted the diagram below the math block the cursor was in.');
	});

	it('finds an embed that planEmbedInsertion separated from the paragraphs around it', () => {
		const note = 'text <div>open\n\na\n\nb\n\nc';
		const lines = note.split('\n');
		const structure = recordedStructure(note);
		const cursor = { line: 6, ch: 0 };
		const insertion = planEmbedInsertion(lines, cursor, structure, '![[X]]');
		expect(movedAwayMessage(lines, cursor, structure, insertion, '![[X]]', 'embed')).toBe(
			'Inserted the embed above the unclosed HTML element, because the editor reads the rest of the note as part of it.',
		);
	});
});
