import { describe, expect, it } from 'vitest';
import { planInsertion } from '../src/core/insertion';

const BLOCK = '```mermaid\nflowchart TB\n```';

const plan = (note: string, line: number, ch: number) => planInsertion(note.split('\n'), { line, ch }, BLOCK);
const at = (line: number, ch: number, toCh = ch) => ({ from: { line, ch }, to: { line, ch: toCh } });

describe('planInsertion', () => {
	it('inserts the block as is on an empty line', () => {
		expect(plan('', 0, 0)).toEqual({ ...at(0, 0), text: BLOCK });
	});

	it('starts a new paragraph when text comes before the cursor', () => {
		expect(plan('Hello', 0, 5)).toEqual({ ...at(0, 5), text: `\n\n${BLOCK}` });
	});

	it('ends the paragraph when text comes after the cursor', () => {
		expect(plan('Hello', 0, 0)).toEqual({ ...at(0, 0), text: `${BLOCK}\n\n` });
	});

	it('splits the line when the cursor is in the middle', () => {
		expect(plan('Hello world', 0, 5)).toEqual({ ...at(0, 5, 6), text: `\n\n${BLOCK}\n\n` });
	});

	it('drops the whitespace at the split so neither half keeps stray spaces', () => {
		expect(plan('Text    more', 0, 6)).toEqual({ ...at(0, 4, 8), text: `\n\n${BLOCK}\n\n` });
		expect(plan('    ', 0, 4), 'an indented blank line').toEqual({ ...at(0, 0, 4), text: BLOCK });
	});

	it('keeps the indentation of the line when the cursor is in it', () => {
		expect(plan('    - nested item', 0, 0)).toEqual({ ...at(0, 0), text: `${BLOCK}\n\n` });
		expect(plan('    - nested item', 0, 2)).toEqual({ ...at(0, 0), text: `${BLOCK}\n\n` });
	});

	it('moves out of a fenced code block to after its closing fence', () => {
		const note = 'Intro\n```js\nconst a = 1;\n```\nOutro';
		expect(plan(note, 2, 5)).toEqual({ ...at(3, 3), text: `\n\n${BLOCK}` });
		expect(plan(note, 1, 0), 'on the opening fence').toEqual({ ...at(3, 3), text: `\n\n${BLOCK}` });
	});

	it('only closes a fence with the same character and at least the same length', () => {
		expect(plan('````md\n```\n~~~\n````\n', 1, 0)).toEqual({ ...at(3, 4), text: `\n\n${BLOCK}` });
		expect(plan('~~~\n```\n~~~', 1, 0)).toEqual({ ...at(2, 3), text: `\n\n${BLOCK}` });
	});

	it('goes before a code block that is never closed, since it runs to the end of the note', () => {
		expect(plan('Intro\n```\ncode\nmore', 2, 2)).toEqual({ ...at(1, 0), text: `${BLOCK}\n\n` });
	});

	it('moves out of a code block that opens on a list item line', () => {
		expect(plan('- item\n- ```js\n  const a = 1;\n  ```\nafter', 2, 14)).toEqual({ ...at(3, 5), text: `\n\n${BLOCK}` });
	});

	it('closes a list item code block at its content column, however deep the item is', () => {
		const nested = ['- a', '  - ```js', '    code', '    ```', '', 'end'].join('\n');
		expect(plan(nested, 5, 3)).toEqual({ ...at(5, 3), text: `\n\n${BLOCK}` });
		expect(plan(nested, 2, 4), 'inside it').toEqual({ ...at(3, 7), text: `\n\n${BLOCK}` });
		expect(plan(['10. ```js', '    code', '    ```', '', 'end'].join('\n'), 4, 3)).toEqual({ ...at(4, 3), text: `\n\n${BLOCK}` });
	});

	it('ends a list item code block where the list item ends', () => {
		expect(plan(['- ```js', '  code', '', 'para', 'end'].join('\n'), 4, 3)).toEqual({ ...at(4, 3), text: `\n\n${BLOCK}` });
	});

	it('ends a quoted code block where the quote ends', () => {
		expect(plan('> ```js\n> code\n\nAfter text', 3, 10)).toEqual({ ...at(3, 10), text: `\n\n${BLOCK}` });
		expect(plan('> ```js\n> code\n\nAfter text', 1, 2), 'inside it').toEqual({
			...at(0, 2),
			text: '```mermaid\n> flowchart TB\n> ```\n> \n> ',
		});
	});

	it('closes a fence only at the same quote depth', () => {
		const note = '```md\n> ```js\n> x\n> ```\n```\nText';
		expect(plan(note, 5, 4), 'after the outer block').toEqual({ ...at(5, 4), text: `\n\n${BLOCK}` });
		expect(plan(note, 3, 2), 'inside the outer block').toEqual({ ...at(4, 3), text: `\n\n${BLOCK}` });
	});

	it('does not close a fence with a line indented more than 3 spaces past it', () => {
		expect(plan('```js\n    ```\n```\nafter', 1, 0)).toEqual({ ...at(2, 3), text: `\n\n${BLOCK}` });
	});

	it('leaves the cursor where it is after a closed code block', () => {
		expect(plan('```\ncode\n```\n', 3, 0)).toEqual({ ...at(3, 0), text: BLOCK });
	});

	it('does not take inline code at the start of a line for a fence', () => {
		expect(plan('```x``` inline\npara', 1, 4)).toEqual({ ...at(1, 4), text: `\n\n${BLOCK}` });
	});

	it('moves out of a code block indented under a list item', () => {
		expect(plan('- item\n\n    ```js\n    code\n    ```', 3, 8)).toEqual({ ...at(4, 7), text: `\n\n${BLOCK}` });
	});

	it('moves out of a code block inside a quote or callout and stays in the quote', () => {
		expect(plan('> [!note]\n> ```js\n> code\n> ```', 2, 6)).toEqual({
			...at(3, 5),
			text: '\n> \n> ```mermaid\n> flowchart TB\n> ```',
		});
	});

	it('moves out of the frontmatter', () => {
		expect(plan('---\ntags: a\n---\nbody', 1, 7)).toEqual({ ...at(2, 3), text: `\n\n${BLOCK}` });
		expect(plan('---\nlead\n...\nbody', 1, 4), 'only --- closes the frontmatter').toEqual({ ...at(1, 4), text: `\n\n${BLOCK}` });
		expect(plan('---\nnot frontmatter', 1, 15), 'no closing line').toEqual({ ...at(1, 15), text: `\n\n${BLOCK}` });
		expect(plan('---\ndescription: |\n  ```js\n---\nbody\nmore', 4, 4), 'a fence inside the frontmatter').toEqual({
			...at(4, 4),
			text: `\n\n${BLOCK}`,
		});
	});

	it('keeps the block inside a quote or callout', () => {
		expect(plan('> Hello', 0, 7)).toEqual({
			...at(0, 7),
			text: '\n> \n> ```mermaid\n> flowchart TB\n> ```',
		});
		expect(plan('> [!note]\n> ', 1, 2)).toEqual({
			...at(1, 2),
			text: '```mermaid\n> flowchart TB\n> ```',
		});
		expect(plan('> Hello', 0, 0), 'cursor before the quote marker').toEqual({
			...at(0, 2),
			text: '```mermaid\n> flowchart TB\n> ```\n> \n> ',
		});
	});

	it('clamps a cursor the note no longer reaches', () => {
		expect(plan('One\nTwo', 9, 9)).toEqual({ ...at(1, 3), text: `\n\n${BLOCK}` });
		expect(plan('One', 0, 9)).toEqual({ ...at(0, 3), text: `\n\n${BLOCK}` });
	});
});
