import { describe, expect, it } from 'vitest';
import { embedReplacement, findMermaidBlock, isSameBlock, toPartNoteBody } from '../src/core/mermaid-block';

const find = (note: string, line: number) => findMermaidBlock(note.split('\n'), line);
const found = (start: number, end: number, source: string) => ({ found: true, block: { start, end, source } });
const missing = (reason: string) => ({ found: false, reason });

const NOTE = ['Intro', '', '```mermaid', 'flowchart LR', '  A --> B', '```', '', 'Outro'].join('\n');

describe('findMermaidBlock', () => {
	it('finds the block when the cursor is on any of its lines, fences included', () => {
		for (const line of [2, 3, 4, 5]) {
			expect(find(NOTE, line)).toMatchObject(found(2, 5, 'flowchart LR\n  A --> B'));
		}
	});

	it('reports the cursor outside every block', () => {
		expect(find(NOTE, 0)).toEqual(missing('outside'));
		expect(find(NOTE, 6)).toEqual(missing('outside'));
		expect(find(NOTE, 7)).toEqual(missing('outside'));
	});

	it('picks the block around the cursor when there are several', () => {
		const note = '```mermaid\nA\n```\n\n```mermaid\nB\n```';
		expect(find(note, 5)).toMatchObject(found(4, 6, 'B'));
	});

	it('accepts tilde fences and longer backtick fences', () => {
		expect(find('~~~mermaid\nA\n~~~', 1)).toMatchObject(found(0, 2, 'A'));
		expect(find('````mermaid\nA\n```\nB\n````', 1)).toMatchObject(found(0, 4, 'A\n```\nB'));
	});

	it('closes only on the same marker at least as long as the opening one', () => {
		expect(find('~~~mermaid\nA\n```\n~~~~', 1)).toMatchObject(found(0, 3, 'A\n```'));
		expect(find('````mermaid\nA\n```', 1)).toEqual(missing('unclosed'));
	});

	it('accepts up to three spaces of indent and an info string after the language', () => {
		expect(find('   ```mermaid  title\nA\n   ```  ', 1)).toMatchObject(found(0, 2, 'A'));
	});

	it('does not take a fence indented four spaces (an indented code block)', () => {
		expect(find('    ```mermaid\n    A\n    ```', 1)).toEqual(missing('outside'));
	});

	it('leaves other languages alone', () => {
		expect(find('```js\nA\n```', 1)).toEqual(missing('code'));
		expect(find('```Mermaid\nA\n```', 1)).toEqual(missing('code'));
		expect(find('```mermaidx\nA\n```', 1)).toEqual(missing('code'));
	});

	it('does not take a ```mermaid example written inside another code block', () => {
		const note = '````md\n```mermaid\nA\n```\n````';
		for (const line of [1, 2, 3]) expect(find(note, line)).toEqual(missing('code'));
	});

	it('does not mistake an inline code span for a fence', () => {
		expect(find('```mermaid``` inline\nA', 1)).toEqual(missing('outside'));
	});

	it('refuses an unclosed block', () => {
		expect(find('Text\n```mermaid\nA', 2)).toEqual(missing('unclosed'));
	});

	it('refuses blocks inside quotes and callouts', () => {
		expect(find('> ```mermaid\n> A\n> ```', 1)).toEqual(missing('container'));
		expect(find('> [!note]\n> ```mermaid\n> A\n> ```', 2)).toEqual(missing('container'));
		expect(find('> > ```mermaid\n> > A\n> > ```', 0)).toEqual(missing('container'));
		expect(find('> quoted text\n> more', 0)).toEqual(missing('outside'));
		expect(find('> ---\n> ```mermaid\n> A\n> ```\n> ---', 2), 'a rule in a quote is not frontmatter').toEqual(missing('container'));
	});

	it('refuses blocks inside list items', () => {
		expect(find('- item\n  ```mermaid\n  A\n  ```', 2)).toEqual(missing('container'));
		expect(find('- ```mermaid\n  A\n  ```', 1)).toEqual(missing('container'));
		expect(find('1. item\n\n   ```mermaid\n   A\n   ```', 3)).toEqual(missing('container'));
	});

	it('takes a top-level block after a list ends', () => {
		const note = '- item\n\n```mermaid\nA\n```';
		expect(find(note, 3)).toMatchObject(found(2, 4, 'A'));
	});

	it('does not let a list item hide a top-level fence that starts at column 0 inside its code', () => {
		// The list item's fence holds lines that look like fences; they must not open a top-level block.
		const note = '- item\n  ```\n  ```mermaid\n  ```\n\n```mermaid\nB\n```';
		expect(find(note, 2)).toEqual(missing('container'));
		expect(find(note, 6)).toMatchObject(found(5, 7, 'B'));
	});

	it('refuses blocks inside an Obsidian comment, which are not drawn', () => {
		expect(find('%%\n```mermaid\nA\n```\n%%', 2)).toEqual(missing('comment'));
		expect(find('Text %% start\n```mermaid\nA\n```\nend %%\n\n```mermaid\nB\n```', 2)).toEqual(missing('comment'));
		expect(find('Text %% start\n```mermaid\nA\n```\nend %%\n\n```mermaid\nB\n```', 7)).toMatchObject(found(6, 8, 'B'));
		expect(find('Inline %%note%% here\n```mermaid\nA\n```', 2)).toMatchObject(found(1, 3, 'A'));
		expect(find('```mermaid\nA %% not a comment\n```\n```mermaid\nB\n```', 4)).toMatchObject(found(3, 5, 'B'));
		expect(find('Use `%%` to comment.\n\n```mermaid\nB\n```', 3), '%% in inline code').toMatchObject(found(2, 4, 'B'));
		expect(find('    %% indented code\n\n```mermaid\nB\n```', 3), '%% in indented code').toMatchObject(found(2, 4, 'B'));
	});

	it('skips frontmatter', () => {
		const note = '---\ntitle: x\n---\n```mermaid\nA\n```';
		expect(find(note, 1)).toEqual(missing('outside'));
		expect(find(note, 4)).toMatchObject(found(3, 5, 'A'));
	});

	it('ends frontmatter only at ---, as Obsidian does', () => {
		const note = '---\ntitle: x\n...\n```mermaid\nA\n```\n---\nBody';
		expect(find(note, 4)).toEqual(missing('outside'));
	});

	it('returns the exact lines of the block, for checking it again later', () => {
		const result = find('```mermaid\nA\n```', 0);
		expect(result.found && result.block.lines).toEqual(['```mermaid', 'A', '```']);
	});
});

describe('isSameBlock', () => {
	const lines = NOTE.split('\n');
	const result = findMermaidBlock(lines, 3);
	if (!result.found) throw new Error('fixture has no block');
	const { block } = result;

	it('accepts the unchanged note', () => {
		expect(isSameBlock(lines, block)).toBe(true);
	});

	it('rejects a note whose block changed, moved, or stopped being a top-level block', () => {
		expect(isSameBlock(lines.map((l) => (l === '  A --> B' ? '  A --> C' : l)), block)).toBe(false);
		expect(isSameBlock(['New line', ...lines], block)).toBe(false);
		expect(isSameBlock(lines.slice(0, 4), block)).toBe(false);
		expect(isSameBlock(['````md', ...lines.slice(1), '````'], block)).toBe(false);
	});
});

describe('toPartNoteBody', () => {
	it('writes just the block with a backtick fence', () => {
		expect(toPartNoteBody('flowchart LR\n  A --> B')).toBe('```mermaid\nflowchart LR\n  A --> B\n```\n');
	});

	it('makes the fence longer than any backtick run that starts a line of the source', () => {
		expect(toPartNoteBody('A\n```\nB')).toBe('````mermaid\nA\n```\nB\n````\n');
	});

	it('keeps an empty block', () => {
		expect(toPartNoteBody('')).toBe('```mermaid\n```\n');
	});
});

describe('embedReplacement', () => {
	const replace = (note: string, line: number) => {
		const lines = note.split('\n');
		const result = findMermaidBlock(lines, line);
		if (!result.found) throw new Error('no block');
		return embedReplacement(lines, result.block, '![[X]]');
	};

	it('replaces the block with the embed when it already stands alone', () => {
		expect(replace('A\n\n```mermaid\nB\n```\n\nC', 3)).toEqual({ from: { line: 2, ch: 0 }, to: { line: 4, ch: 3 }, text: '![[X]]' });
		expect(replace('```mermaid\nB\n```', 1)).toEqual({ from: { line: 0, ch: 0 }, to: { line: 2, ch: 3 }, text: '![[X]]' });
	});

	it('adds blank lines so the embed is its own paragraph', () => {
		expect(replace('Intro:\n```mermaid\nB\n```\nMore', 2)).toEqual({ from: { line: 1, ch: 0 }, to: { line: 3, ch: 3 }, text: '\n![[X]]\n' });
	});
});
