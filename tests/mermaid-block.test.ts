import { describe, expect, it } from 'vitest';
import { blockReplacement, embedReplacement, findMermaidBlock, firstMermaidBlock, firstMermaidSource, isSameBlock, missingBlockMessage, toPartNoteBody } from '../src/core/mermaid-block';
import { recordedStructure } from './recorded-structure';

// 構造の事実は、Obsidian 1.15.1 のエディタの構文木から記録した印で読む（tests/obsidian-tokens.ts）。
const find = (note: string, line: number) => findMermaidBlock(note.split('\n'), recordedStructure(note), line);
const found = (start: number, end: number, source: string) => ({ found: true, block: { start, end, source } });
const missing = (reason: string) => ({ found: false, reason });
const blockAt = (note: string, line: number) => {
	const result = find(note, line);
	if (!result.found) throw new Error(`no block at line ${line}`);
	return result.block;
};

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

	it('takes a fence indented four spaces as indented code, as the editor does', () => {
		expect(find('    ```mermaid\n    A\n    ```', 1)).toEqual(missing('code'));
		expect(find('Para\n    ```mermaid\n    A\n    ```', 2), 'a lazy paragraph line, not code').toEqual(missing('outside'));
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
		expect(find('> [!note]\n> ```js\n> x\n> ```', 2), 'another language in a callout').toEqual(missing('code'));
		expect(find('> quoted text\n> more', 0)).toEqual(missing('outside'));
		expect(find('> ---\n> ```mermaid\n> A\n> ```\n> ---', 2), 'a rule in a quote is not frontmatter').toEqual(missing('container'));
	});

	it('takes a top-level block after a callout', () => {
		expect(find('> [!note]\n> ```mermaid\n> A\n> ```\n\n```mermaid\nB\n```', 6)).toMatchObject(found(5, 7, 'B'));
	});

	it('says a block in a list item is not Mermaid when it is another language, even unclosed', () => {
		expect(find('- item\n  ```js\n  x', 2)).toEqual(missing('code'));
	});

	it('refuses blocks inside list items', () => {
		expect(find('- item\n  ```mermaid\n  A\n  ```', 2)).toEqual(missing('container'));
		expect(find('- ```mermaid\n  A\n  ```', 1)).toEqual(missing('container'));
		expect(find('1. item\n\n   ```mermaid\n   A\n   ```', 3)).toEqual(missing('container'));
		expect(find('- item\n\n    ```mermaid\n    A\n    ```', 3), 'a fence indented 4 spaces in an item').toEqual(missing('container'));
	});

	it('refuses a block in a quote that starts on the first line of a list item, on every line', () => {
		// PR #6 の走査は、1 行目では引用と読まずに `outside` と出していた。
		const note = '- > ```mermaid\n  > A\n  > ```';
		for (const line of [0, 1, 2]) expect(find(note, line)).toEqual(missing('container'));
		expect(find('- > a\n  > b\n\n  ```mermaid\n  A\n  ```', 4), 'a block later in the same item').toEqual(missing('container'));
		expect(find('> callout text\n- > ```mermaid\n  > A\n  > ```', 2), 'right after another quote').toEqual(missing('container'));
		expect(find('%%\n- > ```mermaid\n  > A\n  > ```\n%%', 2), 'inside a comment').toEqual(missing('comment'));
		// 入れ子のリストの記号にも、エディタは印を付けない。1 行目は文字のままで、引用の中は 2 行目の ``` から始まるコードと読む。
		expect(find('- - > ```mermaid\n    > A\n    > ```', 2), 'in a nested list item').toEqual(missing('code'));
		expect(find('- - > ```mermaid\n    > A\n    > ```', 0), 'in a nested list item').toEqual(missing('outside'));
	});

	it('follows the editor where a list item\'s code block runs on past its item', () => {
		// 閲覧モードは `Para` で項目を閉じて下の ```mermaid を描くが、エディタは `- ```js` のブロックを最後の ``` まで続け、図を描かない。
		expect(find('- ```js\n  code\nPara\n```mermaid\nB\n```', 4)).toEqual(missing('code'));
	});

	it('takes a top-level block after a list ends', () => {
		const note = '- item\n\n```mermaid\nA\n```';
		expect(find(note, 3)).toMatchObject(found(2, 4, 'A'));
		expect(find('- item\n```mermaid\nA\n```', 2), 'right under the item').toMatchObject(found(1, 3, 'A'));
	});

	it('does not let a list item hide a top-level fence that starts at column 0 inside its code', () => {
		const note = '- item\n  ```\n  ```mermaid\n  ```\n\n```mermaid\nB\n```';
		expect(find(note, 2), 'an example in the item\'s plain code block').toEqual(missing('code'));
		expect(find(note, 6)).toMatchObject(found(5, 7, 'B'));
	});

	it('refuses blocks inside an Obsidian comment, which are not drawn', () => {
		expect(find('%%\n```mermaid\nA\n```\n%%', 2)).toEqual(missing('comment'));
		expect(find('Text %% start\n```mermaid\nA\n```\nend %%\n\n```mermaid\nB\n```', 2)).toEqual(missing('comment'));
		expect(find('Text %% start\n```mermaid\nA\n```\nend %%\n\n```mermaid\nB\n```', 7)).toMatchObject(found(6, 8, 'B'));
		expect(find('Inline %%note%% here\n```mermaid\nA\n```', 2)).toMatchObject(found(1, 3, 'A'));
		expect(find('```mermaid\nA %% not a comment\n```\n```mermaid\nB\n```', 4)).toMatchObject(found(3, 5, 'B'));
		expect(find('Use `%%` to comment.\n\n```mermaid\nB\n```', 3), '%% in inline code').toMatchObject(found(2, 4, 'B'));
		// エディタは字下げのコードの中の `%%` にもコメントの開きの印を付けるが、どちらのモードでも下の図は描かれる。
		expect(find('    %% indented code\n\n```mermaid\nB\n```', 3), '%% in indented code').toMatchObject(found(2, 4, 'B'));
	});

	it('refuses a block the editor reads as part of a math or HTML block', () => {
		expect(find('$$\n```mermaid\nA\n```\n$$', 2)).toEqual(missing('other-block'));
		// 閲覧モードは描くが、Live Preview は HTML として読み、描かない。
		expect(find('<details>\n\n```mermaid\nA\n```\n\n</details>', 3)).toEqual(missing('other-block'));
		expect(find('  <details>\n\n```mermaid\nA\n```\n\n  </details>', 3), 'an indented HTML block').toEqual(missing('other-block'));
		// 段落の中で閉じない要素の後ろも、エディタはノートの終わりまで HTML として読む。
		expect(find('text <div>open\n\n```mermaid\nA\n```', 3)).toEqual(missing('other-block'));
		expect(find('Some <b>bold\ntext</b> here', 1), 'an element wrapped across a paragraph').toEqual(missing('outside'));
	});

	it('pairs %% the way the views draw it after a %% inside indented code', () => {
		const note = '    %% x\n\n%%\nhidden\n%%\n\n```mermaid\nB\n```';
		expect(find(note, 7)).toMatchObject(found(6, 8, 'B'));
		expect(find(note, 3)).toEqual(missing('comment'));
		expect(find('    %% x\n\nUse `%%` here\n\n```mermaid\nB\n```', 5), 'then %% in inline code').toMatchObject(found(4, 6, 'B'));
		const twice = '    %% a\n\n    %% b\n\n%%\nhidden\n%%\n\n```mermaid\nB\n```';
		expect(find(twice, 9), 'two of them').toMatchObject(found(8, 10, 'B'));
		expect(find(twice, 5), 'two of them').toEqual(missing('comment'));
		// 開いたコメントの中では、字下げした `%%` もコメントを閉じる。
		expect(find('%%\ndraft\n\n    %%\n\n```mermaid\nA\n```', 6), 'closed by an indented %%').toMatchObject(found(5, 7, 'A'));
	});

	it('skips frontmatter', () => {
		const note = '---\ntitle: x\n---\n```mermaid\nA\n```';
		expect(find(note, 1)).toEqual(missing('other-block'));
		expect(find(note, 4)).toMatchObject(found(3, 5, 'A'));
	});

	it('ends frontmatter only at ---, as Obsidian does', () => {
		const note = '---\ntitle: x\n...\n```mermaid\nA\n```\n---\nBody';
		expect(find(note, 4)).toEqual(missing('other-block'));
	});

	it('returns the exact lines of the block, for checking it again later', () => {
		expect(blockAt('```mermaid\nA\n```', 0).lines).toEqual(['```mermaid', 'A', '```']);
	});
});

describe('isSameBlock', () => {
	const block = blockAt(NOTE, 3);
	const same = (note: string) => isSameBlock(note.split('\n'), recordedStructure(note), block);

	it('accepts the unchanged note', () => {
		expect(same(NOTE)).toBe(true);
	});

	it('rejects a note whose block changed, moved, or stopped being a top-level block', () => {
		expect(same(NOTE.replace('A --> B', 'A --> C'))).toBe(false);
		expect(same(`New line\n${NOTE}`)).toBe(false);
		expect(same(NOTE.split('\n').slice(0, 4).join('\n'))).toBe(false);
		expect(same(['````md', ...NOTE.split('\n').slice(1), '````'].join('\n'))).toBe(false);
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
	const replace = (note: string, line: number) => embedReplacement(note.split('\n'), blockAt(note, line), '![[X]]');

	it('replaces the block with the embed when it already stands alone', () => {
		expect(replace('A\n\n```mermaid\nB\n```\n\nC', 3)).toEqual({ from: { line: 2, ch: 0 }, to: { line: 4, ch: 3 }, text: '![[X]]' });
		expect(replace('```mermaid\nB\n```', 1)).toEqual({ from: { line: 0, ch: 0 }, to: { line: 2, ch: 3 }, text: '![[X]]' });
	});

	it('adds blank lines so the embed is its own paragraph', () => {
		expect(replace('Intro:\n```mermaid\nB\n```\nMore', 2)).toEqual({ from: { line: 1, ch: 0 }, to: { line: 3, ch: 3 }, text: '\n![[X]]\n' });
	});
});

describe('blockReplacement', () => {
	it('replaces the body of the block and leaves its fences and the lines around it alone', () => {
		const note = 'A\n\n```mermaid\nB\n```\n\nC';
		const { from, to, text } = blockReplacement(blockAt(note, 3), 'D');
		const lines = note.split('\n');
		const offset = (pos: { line: number; ch: number }) => lines.slice(0, pos.line).join('\n').length + (pos.line > 0 ? 1 : 0) + pos.ch;
		expect(note.slice(0, offset(from)) + text + note.slice(offset(to))).toBe('A\n\n```mermaid\nD\n```\n\nC');
	});
});

describe('missingBlockMessage', () => {
	it('names what the command was going to do', () => {
		expect(missingBlockMessage('outside', 'edit')).toBe('Put the cursor inside a ```mermaid block to edit it.');
		expect(missingBlockMessage('container', 'edit')).toBe('Mermaid blocks inside a quote, callout, or list can\'t be edited. Nothing was changed.');
		expect(missingBlockMessage('unclosed', 'extract')).toBe('This ```mermaid block has no closing fence. Close it, then extract it.');
		expect(missingBlockMessage('outside', 'send')).toBe('Put the cursor inside a ```mermaid block to send it to a canvas.');
		expect(missingBlockMessage('container', 'send')).toBe('Mermaid blocks inside a quote, callout, or list can\'t be sent to a canvas. Nothing was changed.');
		expect(missingBlockMessage('unclosed', 'send')).toBe('This ```mermaid block has no closing fence. Close it, then send it to a canvas.');
	});
});

describe('firstMermaidBlock', () => {
	const block = '```mermaid\nflowchart LR\n  A --> B\n```\n';

	it('takes the block out of a part note, leaving frontmatter and text around it', () => {
		expect(firstMermaidBlock(block)).toBe(block);
		expect(firstMermaidBlock(`---\ntags: [x]\n---\n\n${block}\nA note below.\n`)).toBe(block);
	});

	it('closes only on a bare fence of the same mark, at least as long', () => {
		const long = '````mermaid\nflowchart LR\n```\n~~~~\n````\n';
		expect(firstMermaidBlock(long)).toBe(long);
		expect(firstMermaidBlock('~~~mermaid\nA\n```\n~~~  \n')).toBe('~~~mermaid\nA\n```\n~~~  \n');
		expect(firstMermaidBlock('```mermaid\nA\n```js\n```\n')).toBe('```mermaid\nA\n```js\n```\n');
	});

	it('skips other code blocks and is null without a closed mermaid block', () => {
		expect(firstMermaidBlock('```js\nx\n```\n```mermaid\nA\n```\n')).toBe('```mermaid\nA\n```\n');
		expect(firstMermaidBlock('```mermaid\nA\n')).toBeNull();
		expect(firstMermaidBlock('Just text\n')).toBeNull();
		expect(firstMermaidBlock('```mermaidx\nA\n```\n')).toBeNull();
		expect(firstMermaidBlock('```js\nx\n')).toBeNull();
	});

	it('does not take a ```mermaid example written inside a longer fence', () => {
		expect(firstMermaidBlock('````md\n```mermaid\nA\n```\n````\n```mermaid\nB\n```\n')).toBe('```mermaid\nB\n```\n');
	});

	it('reads CRLF line endings and fences indented up to three spaces', () => {
		expect(firstMermaidBlock('```mermaid\r\nflowchart LR\r\n```\r\n')).toBe('```mermaid\nflowchart LR\n```\n');
		expect(firstMermaidBlock('\uFEFF```mermaid\nA\n```\n'), 'a byte order mark is not a character of the first line').toBe('```mermaid\nA\n```\n');
		expect(firstMermaidBlock('   ```mermaid\nA\n  ```\n')).toBe('   ```mermaid\nA\n  ```\n');
		expect(firstMermaidBlock('    ```mermaid\nA\n```\n'), 'four spaces is indented code, not a fence').toBeNull();
		expect(firstMermaidBlock('```mermaid\nA\n\t```\n　```\n```\n'), 'a tab or a wide space before ``` is not a closing fence')
			.toBe('```mermaid\nA\n\t```\n　```\n```\n');
	});
});

describe('firstMermaidSource', () => {
	it('is the text between the fences of the first mermaid block', () => {
		expect(firstMermaidSource('---\ntags: [x]\n---\n```mermaid\nflowchart LR\n  A --> B\n```\nBelow\n')).toBe('flowchart LR\n  A --> B');
		expect(firstMermaidSource('````mermaid\nA\n```\n````\n')).toBe('A\n```');
		expect(firstMermaidSource('```mermaid\n```\n')).toBe('');
	});

	it('is null without a closed mermaid block', () => {
		expect(firstMermaidSource('```mermaid\nA\n')).toBeNull();
		expect(firstMermaidSource('Text\n')).toBeNull();
	});
});
