// Obsidian のエディタの構文木が、見本のノートの各行に付けた印（ノード名@行の中の桁）。
// e2e/specs/markdown-tokens.spec.ts が、固定した版の Obsidian で今も同じかを確かめ、違えば新しい記録をログに出す。
// 貼り替えたら `npm run format` をかけ、tests/note-structure.test.ts が通るかを見る。
export interface Recording {
	obsidian: string;
	snippets: { text: string; tokens: string[][] }[];
}

export const RECORDING: Recording = {
	obsidian: '1.15.1',
	snippets: [
		{
			text: '---\ntags: a\n---\nbody',
			tokens: [
				[
					'def_hmd-frontmatter@0-3',
				],
				[
					'atom_hmd-frontmatter@0-4',
					'hmd-frontmatter_meta@4-6',
					'hmd-frontmatter@6-7',
				],
				[
					'def_hmd-frontmatter@0-3',
				],
				[],
			],
		},
		{
			text: '---\nnot frontmatter\nmore',
			tokens: [
				[
					'def_hmd-frontmatter@0-3',
				],
				[
					'hmd-frontmatter@0-15',
				],
				[
					'hmd-frontmatter@0-4',
				],
			],
		},
		{
			text: 'Para\n\n    indented code\n\n    more indented\n\nafter',
			tokens: [
				[],
				[],
				[
					'hmd-indented-code_inline-code@4-17',
				],
				[],
				[
					'hmd-indented-code_inline-code@4-17',
				],
				[],
				[],
			],
		},
		{
			text: 'Text\n    not code (lazy)',
			tokens: [
				[],
				[],
			],
		},
		{
			text: '- item one\n  continued\n\n  para in item\n  - nested\n    - deeper\n\n      deeper para\n1. ordered\n   ```js\n   in list code\n   ```\n\nafter',
			tokens: [
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-10',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-10',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-11',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'list-1@2-11',
				],
				[],
				[
					'HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-14',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'list-1@2-14',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-2@0-10',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'formatting_formatting-list_formatting-list-ul_list-2@2-4',
					'list-2@4-10',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-3@0-12',
					'hmd-list-indent_hmd-list-indent-2@0-4',
					'formatting_formatting-list_formatting-list-ul_list-3@4-6',
					'list-3@6-12',
				],
				[],
				[
					'HyperMD-list-line_HyperMD-list-line-3_HyperMD-list-line-nobullet@0-17',
					'hmd-list-indent_hmd-list-indent-3@0-6',
					'list-3@6-17',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-10',
					'formatting_formatting-list_formatting-list-ol_list-1@0-3',
					'list-1@3-10',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg_HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-8',
					'hmd-list-indent_hmd-list-indent-1@0-3',
					'formatting_formatting-code-block_hmd-codeblock_list-1@3-8',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-list-line_HyperMD-list-line-nobullet@0-15',
					'hmd-codeblock@0-15',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-codeblock-end_HyperMD-codeblock-end-bg_HyperMD-list-line_HyperMD-list-line-nobullet@0-6',
					'formatting_formatting-code-block_hmd-codeblock_list-1@0-6',
				],
				[],
				[],
			],
		},
		{
			text: '- a\n\n  ```\n  x\n  ```\n\n- b',
			tokens: [
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-3',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-3',
				],
				[],
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg_HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-5',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'formatting_formatting-code-block_hmd-codeblock_list-1@2-5',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-list-line_HyperMD-list-line-nobullet@0-3',
					'hmd-codeblock@0-3',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-codeblock-end_HyperMD-codeblock-end-bg_HyperMD-list-line_HyperMD-list-line-nobullet@0-5',
					'formatting_formatting-code-block_hmd-codeblock_list-1@0-5',
				],
				[],
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-3',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-3',
				],
			],
		},
		{
			text: '- a\n\n  - b',
			tokens: [
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-3',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-3',
				],
				[],
				[
					'HyperMD-list-line_HyperMD-list-line-2@0-5',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'formatting_formatting-list_formatting-list-ul_list-2@2-4',
					'list-2@4-5',
				],
			],
		},
		{
			text: '- item\n  $$\n  x\n  $$\n- next',
			tokens: [
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-6',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-6',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet_HyperMD-math@0-4',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'formatting_formatting-math_formatting-math-begin_math_math-block@2-4',
				],
				[
					'HyperMD-math@0-3',
					'math@0-3',
				],
				[
					'HyperMD-math@0-4',
					'math@0-2',
					'formatting_formatting-math_formatting-math-end_math_math-@2-4',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-6',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-6',
				],
			],
		},
		{
			text: '- item\n  ```\n  unclosed in item\n\nafter item',
			tokens: [
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-6',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-6',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg_HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-5',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'formatting_formatting-code-block_hmd-codeblock_list-1@2-5',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-list-line_HyperMD-list-line-nobullet@0-18',
					'hmd-codeblock@0-18',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-0',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-list-line_HyperMD-list-line-nobullet@0-10',
					'hmd-codeblock@0-10',
				],
			],
		},
		{
			text: '- item\n\n        list indented code\n\nend',
			tokens: [
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-6',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-6',
				],
				[],
				[
					'HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-26',
					'hmd-list-indent_hmd-list-indent-1@0-8',
					'hmd-indented-code_inline-code@8-26',
				],
				[],
				[],
			],
		},
		{
			text: '$$\nx\n\ny\n$$\n\n%%\nc\n\nd\n%%\nafter',
			tokens: [
				[
					'HyperMD-math@0-2',
					'formatting_formatting-math_formatting-math-begin_math_math-block@0-2',
				],
				[
					'HyperMD-math@0-1',
					'math@0-1',
				],
				[
					'HyperMD-math@0-0',
				],
				[
					'HyperMD-math@0-1',
					'math@0-1',
				],
				[
					'HyperMD-math@0-2',
					'formatting_formatting-math_formatting-math-end_math_math-@0-2',
				],
				[],
				[
					'comment_comment-start_formatting@0-2',
				],
				[
					'comment@0-1',
				],
				[],
				[
					'comment@0-1',
				],
				[
					'comment_comment-end_formatting@0-2',
				],
				[],
			],
		},
		{
			text: '$$\nunclosed math\n\nmore',
			tokens: [
				[
					'HyperMD-math@0-2',
					'formatting_formatting-math_formatting-math-begin_math_math-block@0-2',
				],
				[
					'HyperMD-math@0-13',
					'math@0-13',
				],
				[
					'HyperMD-math@0-0',
				],
				[
					'HyperMD-math@0-4',
					'math@0-4',
				],
			],
		},
		{
			text: '%%\nunclosed comment\n\nmore',
			tokens: [
				[
					'comment_comment-start_formatting@0-2',
				],
				[
					'comment@0-16',
				],
				[],
				[
					'comment@0-4',
				],
			],
		},
		{
			text: '<div>\nhtml\n</div>\n\nafter',
			tokens: [
				[
					'bracket_hmd-html-begin_tag@0-1',
					'tag@1-4',
					'bracket_tag@4-5',
				],
				[],
				[
					'bracket_tag@0-2',
					'tag@2-5',
					'bracket_hmd-html-end_tag@5-6',
				],
				[],
				[],
			],
		},
		{
			text: 'text <div>open\n\nmore',
			tokens: [
				[
					'bracket_hmd-html-begin_tag@5-6',
					'tag@6-9',
					'bracket_tag@9-10',
				],
				[],
				[],
			],
		},
		{
			text: '<!-- html comment\n\nmore -->\n\nafter',
			tokens: [
				[
					'comment_hmd-html-begin@0-17',
				],
				[],
				[
					'comment_hmd-html-end@0-8',
				],
				[],
				[],
			],
		},
		{
			text: 'Last $$inline$$ %%c%% `x` <span>s</span> [[link]] **b**',
			tokens: [
				[
					'formatting_formatting-math_formatting-math-begin_math_math-block@5-7',
					'math@7-13',
					'formatting_formatting-math_formatting-math-end_math_math-@13-15',
					'comment_comment-start_formatting@16-18',
					'comment@18-19',
					'comment_comment-end_formatting@19-21',
					'formatting_formatting-code_inline-code@22-23',
					'inline-code@23-24',
					'formatting_formatting-code_formatting-code-end_inline-code@24-25',
					'bracket_hmd-html-begin_tag@26-27',
					'tag@27-31',
					'bracket_tag@31-32',
					'bracket_tag@33-35',
					'tag@35-39',
					'bracket_hmd-html-end_tag@39-40',
					'formatting-link_formatting-link-start@41-43',
					'hmd-internal-link@43-47',
					'formatting-link_formatting-link-end@47-49',
					'formatting_formatting-strong_strong@50-52',
					'strong@52-53',
					'formatting_formatting-strong_formatting-strong-end_strong@53-55',
				],
			],
		},
		{
			text: '| a | b |\n| - | - |\n| 1 | 2 |\n\nafter',
			tokens: [
				[
					'HyperMD-table-2_HyperMD-table-row_HyperMD-table-row-0@0-9',
					'hmd-table-sep_hmd-table-sep-dummy@0-1',
					'hmd-table-sep_hmd-table-sep-0@4-5',
					'hmd-table-sep_hmd-table-sep-dummy@8-9',
				],
				[
					'HyperMD-table-2_HyperMD-table-row_HyperMD-table-row-1@0-9',
					'hmd-table-sep_hmd-table-sep-dummy@0-1',
					'hmd-table-sep_hmd-table-sep-0@4-5',
					'hmd-table-sep_hmd-table-sep-dummy@8-9',
				],
				[
					'HyperMD-table-2_HyperMD-table-row_HyperMD-table-row-2@0-9',
					'hmd-table-sep_hmd-table-sep-dummy@0-1',
					'hmd-table-sep_hmd-table-sep-0@4-5',
					'hmd-table-sep_hmd-table-sep-dummy@8-9',
				],
				[],
				[],
			],
		},
		{
			text: '```js\ncode\n```\nafter',
			tokens: [
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg@0-5',
					'formatting_formatting-code-block_hmd-codeblock@0-5',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-4',
					'hmd-codeblock@0-4',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-codeblock-end_HyperMD-codeblock-end-bg@0-3',
					'formatting_formatting-code-block_hmd-codeblock@0-3',
				],
				[],
			],
		},
		{
			text: '```\nunclosed\n\nmore',
			tokens: [
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg@0-3',
					'formatting_formatting-code-block_hmd-codeblock@0-3',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-8',
					'hmd-codeblock@0-8',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-0',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-4',
					'hmd-codeblock@0-4',
				],
			],
		},
		{
			text: '> [!note] Title\n> ```js\n> code\n> ```\n> - item\n>   cont\n\nafter',
			tokens: [
				[
					'HyperMD-callout_HyperMD-quote_HyperMD-quote-1@0-15',
					'formatting_formatting-quote_formatting-quote-1_hmd-callout_quote_quote-1@0-10',
					'quote_quote-1@10-15',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-7',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'inline-code_quote_quote-1@2-7',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-6',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'inline-code_quote_quote-1@2-6',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-5',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'inline-code_quote_quote-1@2-5',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-8',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'quote_quote-1@2-8',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-8',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-4',
					'quote_quote-1@4-8',
				],
				[],
				[],
			],
		},
		{
			text: '> quote\nlazy\n> > nested\n> > ```\n> > x\n> > ```',
			tokens: [
				[
					'HyperMD-quote_HyperMD-quote-1@0-7',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'quote_quote-1@2-7',
				],
				[
					'HyperMD-quote_HyperMD-quote-1_HyperMD-quote-lazy@0-4',
					'quote_quote-1@0-4',
				],
				[
					'HyperMD-quote_HyperMD-quote-2@0-10',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'formatting_formatting-quote_formatting-quote-2_quote_quote-2@2-4',
					'quote_quote-2@4-10',
				],
				[
					'HyperMD-quote_HyperMD-quote-2@0-7',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'formatting_formatting-quote_formatting-quote-2_quote_quote-2@2-4',
					'inline-code_quote_quote-2@4-7',
				],
				[
					'HyperMD-quote_HyperMD-quote-2@0-5',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'formatting_formatting-quote_formatting-quote-2_quote_quote-2@2-4',
					'inline-code_quote_quote-2@4-5',
				],
				[
					'HyperMD-quote_HyperMD-quote-2@0-7',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'formatting_formatting-quote_formatting-quote-2_quote_quote-2@2-4',
					'inline-code_quote_quote-2@4-7',
				],
			],
		},
		{
			text: '> ```js\n> code\n\nAfter text',
			tokens: [
				[
					'HyperMD-quote_HyperMD-quote-1@0-7',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'inline-code_quote_quote-1@2-7',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-6',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'inline-code_quote_quote-1@2-6',
				],
				[],
				[
					'inline-code@0-10',
				],
			],
		},
		{
			text: '>quote\n>\n> | t | u |\n> | - | - |',
			tokens: [
				[
					'HyperMD-quote_HyperMD-quote-1@0-6',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-1',
					'quote_quote-1@1-6',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-1',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-1',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-11',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'quote_quote-1@2-11',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-11',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'quote_quote-1@2-11',
				],
			],
		},
		{
			text: '- item\n  $$\n  x\n  $$\n  more',
			tokens: [
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-6',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-6',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet_HyperMD-math@0-4',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'formatting_formatting-math_formatting-math-begin_math_math-block@2-4',
				],
				[
					'HyperMD-math@0-3',
					'math@0-3',
				],
				[
					'HyperMD-math@0-4',
					'math@0-2',
					'formatting_formatting-math_formatting-math-end_math_math-@2-4',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-6',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'list-1@2-6',
				],
			],
		},
		{
			text: '- item\n  %%\n  c\n  %%\n  more',
			tokens: [
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-6',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-6',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-4',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'comment_comment-start_formatting_list-1@2-4',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-3',
					'comment_hmd-list-indent_hmd-list-indent-1@0-2',
					'comment_list-1@2-3',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-4',
					'comment_hmd-list-indent_hmd-list-indent-1@0-2',
					'comment_comment-end_formatting_list-1@2-4',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-6',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'list-1@2-6',
				],
			],
		},
		{
			text: '---\ntitle: a\n\ntags: b\n---\nbody',
			tokens: [
				[
					'def_hmd-frontmatter@0-3',
				],
				[
					'atom_hmd-frontmatter@0-5',
					'hmd-frontmatter_meta@5-7',
					'hmd-frontmatter@7-8',
				],
				[],
				[
					'atom_hmd-frontmatter@0-4',
					'hmd-frontmatter_meta@4-6',
					'hmd-frontmatter@6-7',
				],
				[
					'def_hmd-frontmatter@0-3',
				],
				[],
			],
		},
		{
			text: '- > quote',
			tokens: [
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-9',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-9',
				],
			],
		},
		{
			text: '> ---\n> text',
			tokens: [
				[
					'HyperMD-hr_HyperMD-hr-bg_HyperMD-quote_HyperMD-quote-1@0-5',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'hr@2-5',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-6',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'quote_quote-1@2-6',
				],
			],
		},
		{
			text: '    a\n\n    b',
			tokens: [
				[
					'hmd-indented-code_inline-code@4-5',
				],
				[],
				[
					'hmd-indented-code_inline-code@4-5',
				],
			],
		},
		{
			text: '```\ncode\n',
			tokens: [
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg@0-3',
					'formatting_formatting-code-block_hmd-codeblock@0-3',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-4',
					'hmd-codeblock@0-4',
				],
				[],
			],
		},
		{
			text: '---\na: b\n--- \nbody',
			tokens: [
				[
					'def_hmd-frontmatter@0-3',
				],
				[
					'atom_hmd-frontmatter@0-1',
					'hmd-frontmatter_meta@1-3',
					'hmd-frontmatter@3-4',
				],
				[
					'def_hmd-frontmatter@0-4',
				],
				[],
			],
		},
		{
			text: '> [!note]\n> $$\n> x\n> $$',
			tokens: [
				[
					'HyperMD-callout_HyperMD-quote_HyperMD-quote-1@0-9',
					'formatting_formatting-quote_formatting-quote-1_hmd-callout_quote_quote-1@0-9',
				],
				[
					'HyperMD-quote_HyperMD-quote-1_HyperMD-quote-lazy@0-4',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'formatting_formatting-math_formatting-math-begin_math_math-block@2-4',
				],
				[
					'HyperMD-quote_HyperMD-quote-1_HyperMD-quote-lazy@0-3',
					'math@0-3',
				],
				[
					'HyperMD-quote_HyperMD-quote-1_HyperMD-quote-lazy@0-4',
					'math@0-2',
					'formatting_formatting-math_formatting-math-end_math_math-@2-4',
				],
			],
		},
		{
			text: '\n[!note] Title\n```js\ncode\n```\n- item\n  cont',
			tokens: [
				[],
				[
					'formatting_formatting-link_hmd-barelink_link@0-1',
					'hmd-barelink_link@1-6',
					'formatting_formatting-link_hmd-barelink_link@6-7',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg@0-5',
					'formatting_formatting-code-block_hmd-codeblock@0-5',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-4',
					'hmd-codeblock@0-4',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-codeblock-end_HyperMD-codeblock-end-bg@0-3',
					'formatting_formatting-code-block_hmd-codeblock@0-3',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1@0-6',
					'formatting_formatting-list_formatting-list-ul_list-1@0-2',
					'list-1@2-6',
				],
				[
					'HyperMD-list-line_HyperMD-list-line-1_HyperMD-list-line-nobullet@0-6',
					'hmd-list-indent_hmd-list-indent-1@0-2',
					'list-1@2-6',
				],
			],
		},
		{
			text: '\nquote\nlazy\n> nested\n> ```\n> x\n> ```',
			tokens: [
				[],
				[],
				[],
				[
					'HyperMD-quote_HyperMD-quote-1@0-8',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'quote_quote-1@2-8',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-5',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'inline-code_quote_quote-1@2-5',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-3',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'inline-code_quote_quote-1@2-3',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-5',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'inline-code_quote_quote-1@2-5',
				],
			],
		},
		{
			text: '\nnested\n```\nx\n```',
			tokens: [
				[],
				[],
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg@0-3',
					'formatting_formatting-code-block_hmd-codeblock@0-3',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-1',
					'hmd-codeblock@0-1',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-codeblock-end_HyperMD-codeblock-end-bg@0-3',
					'formatting_formatting-code-block_hmd-codeblock@0-3',
				],
			],
		},
		{
			text: '\n```js\ncode',
			tokens: [
				[],
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg@0-5',
					'formatting_formatting-code-block_hmd-codeblock@0-5',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-4',
					'hmd-codeblock@0-4',
				],
			],
		},
		{
			text: '\nquote\n\n| t | u |\n| - | - |',
			tokens: [
				[],
				[],
				[],
				[
					'HyperMD-table-2_HyperMD-table-row_HyperMD-table-row-0@0-9',
					'hmd-table-sep_hmd-table-sep-dummy@0-1',
					'hmd-table-sep_hmd-table-sep-0@4-5',
					'hmd-table-sep_hmd-table-sep-dummy@8-9',
				],
				[
					'HyperMD-table-2_HyperMD-table-row_HyperMD-table-row-1@0-9',
					'hmd-table-sep_hmd-table-sep-dummy@0-1',
					'hmd-table-sep_hmd-table-sep-0@4-5',
					'hmd-table-sep_hmd-table-sep-dummy@8-9',
				],
			],
		},
		{
			text: '\n---\ntext',
			tokens: [
				[],
				[
					'HyperMD-hr_HyperMD-hr-bg@0-3',
					'hr@0-3',
				],
				[],
			],
		},
		{
			text: '\nquote',
			tokens: [
				[],
				[],
			],
		},
		{
			text: '\n[!note]\n$$\nx\n$$',
			tokens: [
				[],
				[
					'formatting_formatting-link_hmd-barelink_link@0-1',
					'hmd-barelink_link@1-6',
					'formatting_formatting-link_hmd-barelink_link@6-7',
				],
				[
					'HyperMD-math@0-2',
					'formatting_formatting-math_formatting-math-begin_math_math-block@0-2',
				],
				[
					'HyperMD-math@0-1',
					'math@0-1',
				],
				[
					'HyperMD-math@0-2',
					'formatting_formatting-math_formatting-math-end_math_math-@0-2',
				],
			],
		},
		{
			text: '\n---\n```js\ncode\n```',
			tokens: [
				[],
				[
					'HyperMD-hr_HyperMD-hr-bg@0-3',
					'hr@0-3',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg@0-5',
					'formatting_formatting-code-block_hmd-codeblock@0-5',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-4',
					'hmd-codeblock@0-4',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-codeblock-end_HyperMD-codeblock-end-bg@0-3',
					'formatting_formatting-code-block_hmd-codeblock@0-3',
				],
			],
		},
		{
			text: '> ---\n> ```js\n> code\n> ```',
			tokens: [
				[
					'HyperMD-hr_HyperMD-hr-bg_HyperMD-quote_HyperMD-quote-1@0-5',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'hr@2-5',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-7',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'inline-code_quote_quote-1@2-7',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-6',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'inline-code_quote_quote-1@2-6',
				],
				[
					'HyperMD-quote_HyperMD-quote-1@0-5',
					'formatting_formatting-quote_formatting-quote-1_quote_quote-1@0-2',
					'inline-code_quote_quote-1@2-5',
				],
			],
		},
		{
			text: '````md\n```\n~~~\n````\nafter',
			tokens: [
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg@0-6',
					'formatting_formatting-code-block_hmd-codeblock@0-6',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-3',
					'hmd-codeblock@0-3',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-3',
					'hmd-codeblock@0-3',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-codeblock-end_HyperMD-codeblock-end-bg@0-4',
					'formatting_formatting-code-block_hmd-codeblock@0-4',
				],
				[],
			],
		},
		{
			text: '~~~\n```\n~~~\nafter',
			tokens: [
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg@0-3',
					'formatting_formatting-code-block_hmd-codeblock@0-3',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-3',
					'hmd-codeblock@0-3',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-codeblock-end_HyperMD-codeblock-end-bg@0-3',
					'formatting_formatting-code-block_hmd-codeblock@0-3',
				],
				[],
			],
		},
		{
			text: '```js\n    ```\n```\nafter',
			tokens: [
				[
					'HyperMD-codeblock_HyperMD-codeblock-begin_HyperMD-codeblock-begin-bg_HyperMD-codeblock-bg@0-5',
					'formatting_formatting-code-block_hmd-codeblock@0-5',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg@0-7',
					'hmd-codeblock@0-7',
				],
				[
					'HyperMD-codeblock_HyperMD-codeblock-bg_HyperMD-codeblock-end_HyperMD-codeblock-end-bg@0-3',
					'formatting_formatting-code-block_hmd-codeblock@0-3',
				],
				[],
			],
		},
		{
			text: '```x``` inline\npara',
			tokens: [
				[
					'formatting_formatting-code_inline-code@0-3',
					'inline-code@3-4',
					'formatting_formatting-code_formatting-code-end_inline-code@4-7',
				],
				[],
			],
		},
		{
			text: '---\ndescription: |\n  ```js\n---\nbody\nmore',
			tokens: [
				[
					'def_hmd-frontmatter@0-3',
				],
				[
					'atom_hmd-frontmatter@0-11',
					'hmd-frontmatter_meta@11-14',
				],
				[
					'hmd-frontmatter_string@0-7',
				],
				[
					'def_hmd-frontmatter@0-3',
				],
				[],
				[],
			],
		},
		{
			text: '---\nlead\n...\nbody',
			tokens: [
				[
					'def_hmd-frontmatter@0-3',
				],
				[
					'hmd-frontmatter@0-4',
				],
				[
					'def_hmd-frontmatter@0-3',
				],
				[
					'hmd-frontmatter@0-4',
				],
			],
		},
		{
			text: 'text <div>open\n\n```js\ncode\n```',
			tokens: [
				[
					'bracket_hmd-html-begin_tag@5-6',
					'tag@6-9',
					'bracket_tag@9-10',
				],
				[],
				[],
				[],
				[],
			],
		},
	],
};
