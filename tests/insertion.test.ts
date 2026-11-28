import { describe, expect, it } from 'vitest';
import { type LineContainer, type NoteStructure, planInsertion, type Region, type RegionKind } from '../src/core/insertion';

const BLOCK = '```mermaid\nflowchart TB\n```';

const NONE: NoteStructure = { regions: [], containers: [] };

const plan = (note: string, line: number, ch: number, structure: NoteStructure = NONE) =>
	planInsertion(note.split('\n'), { line, ch }, structure, BLOCK);
const at = (line: number, ch: number, toCh = ch) => ({ from: { line, ch }, to: { line, ch: toCh } });
const region = ([line, ch]: [number, number], [endLine, endCh]: [number, number], closed = true, kind: RegionKind = 'code'): Region => ({
	kind,
	start: { line, ch },
	end: { line: endLine, ch: endCh },
	closed,
});
const container = (quote: string, indent: number, contentStart = quote.length + indent): LineContainer => ({
	quote,
	indent,
	contentStart,
});
/** 行ごとの入れ物を、行番号をキーにして並べる。 */
const containers = (byLine: Record<number, LineContainer>) =>
	Array.from({ length: Math.max(-1, ...Object.keys(byLine).map(Number)) + 1 }, (_, line) => byLine[line]);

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
		expect(plan('   text', 0, 0)).toEqual({ ...at(0, 0), text: `${BLOCK}\n\n` });
		expect(plan('   text', 0, 2)).toEqual({ ...at(0, 0), text: `${BLOCK}\n\n` });
	});

	it('clamps a cursor the note no longer reaches', () => {
		expect(plan('One\nTwo', 9, 9)).toEqual({ ...at(1, 3), text: `\n\n${BLOCK}` });
		expect(plan('One', 0, 9)).toEqual({ ...at(0, 3), text: `\n\n${BLOCK}` });
	});
});

describe('planInsertion out of a region it must not enter', () => {
	const fenced = 'Intro\n```js\nconst a = 1;\n```\nOutro';
	const code = { regions: [region([1, 0], [3, 3])], containers: [] };

	it('moves out of a closed region to after its end', () => {
		expect(plan(fenced, 2, 5, code)).toEqual({ ...at(3, 3), text: `\n\n${BLOCK}` });
		expect(plan(fenced, 1, 1, code), 'on its first line').toEqual({ ...at(3, 3), text: `\n\n${BLOCK}` });
		expect(plan(fenced, 1, 0, code), 'just before it').toEqual({ ...at(1, 0), text: `${BLOCK}\n\n` });
		expect(plan(fenced, 3, 3, code), 'just after its end').toEqual({ ...at(3, 3), text: `\n\n${BLOCK}` });
		expect(plan(fenced, 4, 0, code), 'on the next line').toEqual({ ...at(4, 0), text: `${BLOCK}\n\n` });
	});

	it('goes before a region that never closes, since it runs to the end of the note', () => {
		const open = { regions: [region([1, 0], [3, 4], false)], containers: [] };
		expect(plan('Intro\n```\ncode\nmore', 2, 2, open)).toEqual({ ...at(1, 0), text: `${BLOCK}\n\n` });
	});

	it('takes the end of the note as inside a region that never closes', () => {
		const open = { regions: [region([0, 0], [2, 0], false)], containers: [] };
		expect(plan('```\ncode\n', 2, 0, open)).toEqual({ ...at(0, 0), text: `${BLOCK}\n\n` });
	});

	it('follows the outermost region when one is inside another', () => {
		const note = '%%\n```\ncode\n```\n%%\nafter';
		const nested = { regions: [region([1, 0], [3, 3]), region([0, 0], [4, 2])], containers: [] };
		expect(plan(note, 2, 2, nested)).toEqual({ ...at(4, 2), text: `\n\n${BLOCK}` });
	});

	it('leaves an overlapping region too when the end of one falls inside the other', () => {
		// 表の途中で閉じないコメントが始まる。表の後ろは、まだコメントの中。
		const note = '| a |\n| %% |\n| b |\nafter';
		const overlap = { regions: [region([0, 0], [2, 5], true, 'table'), region([1, 2], [3, 5], false, 'comment')], containers: [] };
		expect(plan(note, 2, 3, overlap)).toEqual({ ...at(0, 0), text: `${BLOCK}\n\n` });
	});

	it('splits the line after a region that ends in the middle of it', () => {
		const comment = { regions: [region([0, 5], [0, 13])], containers: [] };
		expect(plan('Text %%note%% more', 0, 8, comment)).toEqual({ ...at(0, 13, 14), text: `\n\n${BLOCK}\n\n` });
		expect(plan('Text %%note%% more', 0, 5, comment), 'just before it').toEqual({ ...at(0, 4, 5), text: `\n\n${BLOCK}\n\n` });
	});

	it('takes the start of the frontmatter as inside it, since a block before it would end it', () => {
		const frontmatter = { regions: [region([0, 0], [2, 3], true, 'frontmatter')], containers: [] };
		expect(plan('---\na: b\n---\nbody', 0, 0, frontmatter)).toEqual({ ...at(2, 3), text: `\n\n${BLOCK}` });
	});

	it('keeps the container of the line the region starts on', () => {
		// 数式の中の行には、リストの印が付かない。
		const note = '- item\n  $$\n  x\n  $$\n- next';
		const math = {
			regions: [region([1, 2], [3, 4])],
			containers: containers({ 0: container('', 2), 1: container('', 2), 4: container('', 2) }),
		};
		expect(plan(note, 2, 3, math)).toEqual({ ...at(3, 4), text: '\n\n  ```mermaid\n  flowchart TB\n  ```' });
	});
});

describe('planInsertion in a quote or callout', () => {
	it('keeps the block inside a quote or callout', () => {
		const quote = { regions: [], containers: [container('> ', 0)] };
		expect(plan('> Hello', 0, 7, quote)).toEqual({
			...at(0, 7),
			text: '\n> \n> ```mermaid\n> flowchart TB\n> ```',
		});
		expect(plan('> Hello', 0, 0, quote), 'cursor before the quote marker').toEqual({
			...at(0, 2),
			text: '```mermaid\n> flowchart TB\n> ```\n> \n> ',
		});
		const callout = { regions: [], containers: [container('> ', 0), container('> ', 0)] };
		expect(plan('> [!note]\n> ', 1, 2, callout)).toEqual({ ...at(1, 2), text: '```mermaid\n> flowchart TB\n> ```' });
	});

	it('moves out of a code block inside a callout and stays in it', () => {
		const note = '> [!note]\n> ```js\n> code\n> ```';
		const structure = {
			regions: [region([1, 2], [3, 5])],
			containers: [container('> ', 0), container('> ', 0), container('> ', 0), container('> ', 0)],
		};
		expect(plan(note, 2, 6, structure)).toEqual({ ...at(3, 5), text: '\n> \n> ```mermaid\n> flowchart TB\n> ```' });
	});

	it('goes before a quoted code block that never closes', () => {
		const note = '> ```js\n> code\n\nAfter text';
		const structure = {
			regions: [region([0, 2], [1, 6], false)],
			containers: [container('> ', 0), container('> ', 0)],
		};
		expect(plan(note, 1, 2, structure)).toEqual({ ...at(0, 2), text: '```mermaid\n> flowchart TB\n> ```\n> \n> ' });
		expect(plan(note, 3, 10, structure), 'after the quote').toEqual({ ...at(3, 10), text: `\n\n${BLOCK}` });
	});

	it('keeps a lazy line in the quote by giving the new lines the quote marker', () => {
		const structure = { regions: [], containers: [container('> ', 0), container('> ', 0, 0)] };
		expect(plan('> quote\nlazy', 1, 0, structure)).toEqual({
			...at(1, 0),
			text: '> ```mermaid\n> flowchart TB\n> ```\n> \n> ',
		});
	});
});

describe('planInsertion in a list item', () => {
	it('indents the block to the content of the item so the list goes on', () => {
		const structure = { regions: [], containers: [container('', 2), container('', 2)] };
		expect(plan('- item\n- next', 0, 6, structure)).toEqual({ ...at(0, 6), text: '\n\n  ```mermaid\n  flowchart TB\n  ```' });
	});

	it('uses the content column of a nested or ordered item', () => {
		const nested = { regions: [], containers: [container('', 2), container('', 6)] };
		expect(plan('- a\n    - deep', 1, 10, nested)).toEqual({ ...at(1, 10), text: '\n\n      ```mermaid\n      flowchart TB\n      ```' });
		const ordered = { regions: [], containers: [container('', 3)] };
		expect(plan('1. step', 0, 7, ordered)).toEqual({ ...at(0, 7), text: '\n\n   ```mermaid\n   flowchart TB\n   ```' });
	});

	it('splits an item and keeps both halves in it', () => {
		const structure = { regions: [], containers: [container('', 2)] };
		expect(plan('- one two', 0, 5, structure)).toEqual({ ...at(0, 5, 6), text: '\n\n  ```mermaid\n  flowchart TB\n  ```\n\n  ' });
	});

	it('puts the block at the start of the item text when the cursor is on the marker', () => {
		const structure = { regions: [], containers: [container('', 2)] };
		expect(plan('- item', 0, 1, structure)).toEqual({ ...at(0, 2), text: '```mermaid\n  flowchart TB\n  ```\n\n  ' });
	});

	it('indents the block on a blank line inside the item', () => {
		const structure = { regions: [], containers: [container('', 2), container('', 2, 0), container('', 2)] };
		expect(plan('- a\n\n  more', 1, 0, structure)).toEqual({ ...at(1, 0), text: '  ```mermaid\n  flowchart TB\n  ```' });
	});

	it('indents the block on a blank quote line inside a quoted list item', () => {
		const item = container('> ', 2);
		const structure = { regions: [], containers: [item, container('>', 2, 1), item] };
		expect(plan('> - a\n>\n> - b', 1, 1, structure)).toEqual({ ...at(1, 1), text: '  ```mermaid\n>  flowchart TB\n>  ```' });
	});

	it('indents the block on a lazy line that is indented less than the item', () => {
		const structure = { regions: [], containers: [container('', 2), container('', 2, 1)] };
		expect(plan('- a\n b', 1, 0, structure)).toEqual({ ...at(1, 1), text: ' ```mermaid\n  flowchart TB\n  ```\n\n  ' });
	});

	it('keeps a list inside a quote', () => {
		const structure = { regions: [], containers: [container('> ', 2)] };
		expect(plan('> - item', 0, 8, structure)).toEqual({ ...at(0, 8), text: '\n> \n>   ```mermaid\n>   flowchart TB\n>   ```' });
	});

	it('moves out of a code block in an item and stays in the item', () => {
		const note = '- item\n- ```js\n  const a = 1;\n  ```\nafter';
		const structure = {
			regions: [region([1, 2], [3, 5])],
			containers: containers({ 0: container('', 2), 1: container('', 2), 4: container('', 0) }),
		};
		expect(plan(note, 2, 14, structure)).toEqual({ ...at(3, 5), text: '\n\n  ```mermaid\n  flowchart TB\n  ```' });
	});
});
