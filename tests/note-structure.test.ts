import { describe, expect, it } from 'vitest';
import { type LineContainer, planInsertion, type Region, type RegionKind } from '../src/core/insertion';
import { type LineTokens, type ParseMarkdown, readStructure } from '../src/core/note-structure';
import { RECORDING } from './obsidian-tokens';

// 印は、Obsidian のエディタの構文木から記録した物（e2e/specs/markdown-tokens.spec.ts が今の版と同じかを見る）。
const TOKEN = /^(.*)@(\d+)-(\d+)$/;

function tokensFor(text: string): LineTokens[] {
	const snippet = RECORDING.snippets.find((snippet) => snippet.text === text);
	if (!snippet) throw new Error(`not recorded: ${JSON.stringify(text)}`);
	return snippet.tokens.map((line) => line.map((token) => {
		const [, name = '', from = '', to = ''] = token.match(TOKEN) ?? [];
		return { classes: name.split('_'), from: Number(from), to: Number(to) };
	}));
}

const parse: ParseMarkdown = (lines) => tokensFor(lines.join('\n'));
const read = (text: string) => readStructure(text.split('\n'), tokensFor(text), parse);

const region = ([line, ch]: [number, number], [endLine, endCh]: [number, number], closed = true, kind: RegionKind = 'code'): Region => ({
	kind,
	start: { line, ch },
	end: { line: endLine, ch: endCh },
	closed,
});
const c = (quote: string, indent: number, contentStart: number): LineContainer => ({ quote, indent, contentStart });
const none = (lines: number) => Array.from({ length: lines }, () => undefined);

describe('readStructure', () => {
	it('reads the frontmatter, which runs to the end of the note when it never closes', () => {
		expect(read('---\ntags: a\n---\nbody')).toEqual({ regions: [region([0, 0], [2, 3], true, 'frontmatter')], containers: none(4) });
		expect(read('---\nnot frontmatter\nmore').regions).toEqual([region([0, 0], [2, 4], false, 'frontmatter')]);
		expect(read('---\ntitle: a\n\ntags: b\n---\nbody').regions, 'a blank line inside it').toEqual([region([0, 0], [4, 3], true, 'frontmatter')]);
		expect(read('---\na: b\n--- \nbody').regions, 'a space after the closing line').toEqual([region([0, 0], [2, 4], true, 'frontmatter')]);
		expect(read('---\ndescription: |\n  ```js\n---\nbody\nmore').regions, 'a fence in a YAML value').toEqual([
			region([0, 0], [3, 3], true, 'frontmatter'),
		]);
		// エディタは `...` の後ろも frontmatter として読み続ける。
		expect(read('---\nlead\n...\nbody').regions, 'only --- closes it').toEqual([region([0, 0], [3, 4], false, 'frontmatter')]);
	});

	it('reads fenced code blocks, open or closed', () => {
		expect(read('```js\ncode\n```\nafter').regions).toEqual([region([0, 0], [2, 3])]);
		expect(read('```\nunclosed\n\nmore').regions).toEqual([region([0, 0], [3, 4], false)]);
		expect(read('```\ncode\n').regions, 'ending on a blank line').toEqual([region([0, 0], [2, 0], false)]);
		expect(read('````md\n```\n~~~\n````\nafter').regions, 'a shorter or other fence inside').toEqual([region([0, 0], [3, 4])]);
		expect(read('~~~\n```\n~~~\nafter').regions, 'a backtick fence inside tildes').toEqual([region([0, 0], [2, 3])]);
		expect(read('```js\n    ```\n```\nafter').regions, 'a fence indented 4 spaces does not close').toEqual([region([0, 0], [2, 3])]);
		expect(read('```x``` inline\npara').regions, 'inline code at the start of a line').toEqual([]);
	});

	it('reads math and comment blocks, open or closed', () => {
		expect(read('$$\nx\n\ny\n$$\n\n%%\nc\n\nd\n%%\nafter').regions).toEqual([region([0, 0], [4, 2], true, 'math'), region([6, 0], [10, 2], true, 'comment')]);
		expect(read('$$\nunclosed math\n\nmore').regions).toEqual([region([0, 0], [3, 4], false, 'math')]);
		expect(read('%%\nunclosed comment\n\nmore').regions).toEqual([region([0, 0], [3, 4], false, 'comment')]);
	});

	it('reads HTML blocks and comments, and an element that never closes runs to the end', () => {
		expect(read('<div>\nhtml\n</div>\n\nafter').regions).toEqual([region([0, 0], [2, 6], true, 'html')]);
		expect(read('<!-- html comment\n\nmore -->\n\nafter').regions).toEqual([region([0, 0], [2, 8], true, 'html')]);
		expect(read('text <div>open\n\nmore').regions).toEqual([region([0, 5], [2, 4], false, 'html')]);
		// エディタは閉じない要素の後ろを解析しない。コードブロックにも印が付かない。
		expect(read('text <div>open\n\n```js\ncode\n```').regions, 'a code block after it').toEqual([
			region([0, 5], [4, 3], false, 'html'),
		]);
	});

	it('reads math, a comment and HTML in the middle of a line, but not inline code or links', () => {
		expect(read('Last $$inline$$ %%c%% `x` <span>s</span> [[link]] **b**').regions).toEqual([
			region([0, 5], [0, 15], true, 'math'),
			region([0, 16], [0, 21], true, 'comment'),
			region([0, 26], [0, 40], true, 'html'),
		]);
	});

	it('reads indented code and tables from their lines', () => {
		expect(read('Para\n\n    indented code\n\n    more indented\n\nafter').regions, 'a blank line inside it').toEqual([
			region([2, 0], [4, 17], true, 'indented-code'),
		]);
		expect(read('    a\n\n    b').regions, 'at the start of the note').toEqual([region([0, 0], [2, 5], true, 'indented-code')]);
		expect(read('Text\n    not code (lazy)').regions, 'a paragraph continuation').toEqual([]);
		expect(read('| a | b |\n| - | - |\n| 1 | 2 |\n\nafter').regions).toEqual([region([0, 0], [2, 9], true, 'table')]);
	});

	it('reads the content column of list items, nested and ordered, and their blank lines', () => {
		expect(read([
			'- item one',
			'  continued',
			'',
			'  para in item',
			'  - nested',
			'    - deeper',
			'',
			'      deeper para',
			'1. ordered',
			'   ```js',
			'   in list code',
			'   ```',
			'',
			'after',
		].join('\n'))).toEqual({
			regions: [region([9, 0], [11, 6])],
			containers: [
				c('', 2, 2),
				c('', 2, 2),
				c('', 2, 0),
				c('', 2, 2),
				c('', 4, 4),
				c('', 6, 6),
				c('', 6, 0),
				c('', 6, 6),
				c('', 3, 3),
				c('', 3, 3),
				undefined,
				undefined,
				undefined,
				undefined,
			],
		});
	});

	it('takes a blank line before the next item or a nested list as inside the item above', () => {
		expect(read('- a\n\n  ```\n  x\n  ```\n\n- b').containers).toEqual([
			c('', 2, 2),
			c('', 2, 0),
			c('', 2, 2),
			undefined,
			undefined,
			c('', 2, 0),
			c('', 2, 2),
		]);
		expect(read('- a\n\n  - b').containers).toEqual([c('', 2, 2), c('', 2, 0), c('', 4, 4)]);
	});

	it('reads blocks inside list items', () => {
		expect(read('- item\n  $$\n  x\n  $$\n- next')).toEqual({
			regions: [region([1, 2], [3, 4], true, 'math')],
			containers: [c('', 2, 2), c('', 2, 2), undefined, undefined, c('', 2, 2)],
		});
		expect(read('- item\n  $$\n  x\n  $$\n  more').containers, 'the item goes on after the math').toEqual([
			c('', 2, 2),
			c('', 2, 2),
			undefined,
			undefined,
			c('', 2, 2),
		]);
		expect(read('- item\n  %%\n  c\n  %%\n  more').containers[4], 'the item goes on after the comment').toEqual(c('', 2, 2));
		expect(read('- item\n  ```\n  unclosed in item\n\nafter item').regions, 'a fence that never closes').toEqual([
			region([1, 0], [4, 10], false),
		]);
		expect(read('- item\n\n        list indented code\n\nend')).toEqual({
			regions: [region([2, 0], [2, 26], true, 'indented-code')],
			containers: [c('', 2, 2), c('', 2, 0), c('', 2, 2), undefined, undefined],
		});
	});

	it('reads the inside of a callout, which the editor leaves unparsed', () => {
		expect(read('> [!note] Title\n> ```js\n> code\n> ```\n> - item\n>   cont\n\nafter')).toEqual({
			regions: [region([1, 2], [3, 5])],
			containers: [
				c('> ', 0, 2),
				c('> ', 0, 2),
				c('> ', 0, 2),
				c('> ', 0, 2),
				c('> ', 2, 4),
				c('> ', 2, 4),
				undefined,
				undefined,
			],
		});
	});

	it('reads nested quotes and lazy lines', () => {
		expect(read('> quote\nlazy\n> > nested\n> > ```\n> > x\n> > ```')).toEqual({
			regions: [region([3, 4], [5, 7])],
			containers: [c('> ', 0, 2), c('> ', 0, 0), c('> > ', 0, 4), c('> > ', 0, 4), c('> > ', 0, 4), c('> > ', 0, 4)],
		});
	});

	it('reads a quoted code block that the end of the quote leaves open', () => {
		expect(read('> ```js\n> code\n\nAfter text')).toEqual({
			regions: [region([0, 2], [1, 6], false)],
			containers: [c('> ', 0, 2), c('> ', 0, 2), undefined, undefined],
		});
	});

	it('reads a math block in a callout, whose lines the editor takes as math, markers and all', () => {
		expect(read('> [!note]\n> $$\n> x\n> $$')).toEqual({
			regions: [region([1, 2], [3, 4], true, 'math')],
			containers: [c('> ', 0, 2), c('> ', 0, 2), c('> ', 0, 2), c('> ', 0, 2)],
		});
	});

	it('reads no frontmatter at the top of a quote', () => {
		expect(read('> ---\n> text')).toEqual({ regions: [], containers: [c('> ', 0, 2), c('> ', 0, 2)] });
		expect(read('> ---\n> ```js\n> code\n> ```').regions, 'a code block after it').toEqual([region([1, 2], [3, 5])]);
	});

	it('takes a quote marker after a list marker as text, as the editor does', () => {
		expect(read('- > quote')).toEqual({ regions: [], containers: [c('', 2, 2)] });
	});

	it('keeps the quote markers as written', () => {
		expect(read('>quote\n>\n> | t | u |\n> | - | - |')).toEqual({
			regions: [region([2, 2], [3, 11], true, 'table')],
			containers: [c('>', 0, 1), c('>', 0, 1), c('> ', 0, 2), c('> ', 0, 2)],
		});
	});
});

describe('planInsertion on a recorded note', () => {
	const BLOCK = '```mermaid\nflowchart TB\n```';
	const insert = (text: string, line: number, ch: number) =>
		planInsertion(text.split('\n'), { line, ch }, read(text), BLOCK);

	it('stays in the list item when the cursor is in a list', () => {
		expect(insert('- a\n\n  - b', 1, 0)).toEqual({
			from: { line: 1, ch: 0 },
			to: { line: 1, ch: 0 },
			text: '  ```mermaid\n  flowchart TB\n  ```',
		});
	});

	it('goes before a code block that never closes, even from the end of the note', () => {
		expect(insert('```\ncode\n', 2, 0)).toEqual({ from: { line: 0, ch: 0 }, to: { line: 0, ch: 0 }, text: `${BLOCK}\n\n` });
	});

	it('goes after the math block in a list item and stays in the item', () => {
		expect(insert('- item\n  $$\n  x\n  $$\n- next', 2, 1)).toEqual({
			from: { line: 3, ch: 4 },
			to: { line: 3, ch: 4 },
			text: '\n\n  ```mermaid\n  flowchart TB\n  ```',
		});
	});

	it('goes after the code block in a callout and stays in the callout', () => {
		expect(insert('> [!note] Title\n> ```js\n> code\n> ```\n> - item\n>   cont\n\nafter', 2, 4)).toEqual({
			from: { line: 3, ch: 5 },
			to: { line: 3, ch: 5 },
			text: '\n> \n> ```mermaid\n> flowchart TB\n> ```',
		});
	});
});
