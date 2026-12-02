import { describe, expect, it } from 'vitest';
import { answerToPrefill, extractAnswer, NO_DIAGRAM, NOT_ONE_OBJECT, PROMPT_NOT_ANSWER, readAnswer, shortReasons } from '../src/core/ai-answer';
import { aiPrompt } from '../src/core/ai-prompt';
import { diagramDefinition } from '../src/core/diagrams';

// 「Paste diagram from AI」に貼られた AI の答え：フェンスと説明文を落とし、GUI で開くか、Preview only か、理由だけかを決める。

const FLOWCHART = ['flowchart LR', '    n1["Start"]', '    n2["Done"]', '    n1 --> n2'].join('\n');

const looksLikeAnswer = (text: string) => answerToPrefill(text) !== null;

describe('extractAnswer', () => {
	it('takes the first ```mermaid block and drops the text around it', () => {
		const text = ['Sure! Here is your diagram:', '', '```mermaid', FLOWCHART, '```', '', 'Let me know if you want changes.', '```mermaid', 'mindmap', '```'].join('\n');
		expect(extractAnswer(text)).toBe(FLOWCHART);
	});

	it('reads ~~~ fences, longer fences, info after the language, and \\r\\n', () => {
		expect(extractAnswer(`~~~mermaid\n${FLOWCHART}\n~~~`)).toBe(FLOWCHART);
		expect(extractAnswer(`\`\`\`\`mermaid title\n${FLOWCHART}\n\`\`\`\nstill inside\n\`\`\`\``)).toBe(`${FLOWCHART}\n\`\`\`\nstill inside`);
		expect(extractAnswer(`text\r\n\`\`\`mermaid\r\n${FLOWCHART.replace(/\n/g, '\r\n')}\r\n\`\`\`\r\n`)).toBe(FLOWCHART);
	});

	it('reads a fence indented in a list item, taking the indent off its lines', () => {
		const indented = (indent: string) => ['1. Here is the diagram:', `${indent}\`\`\`mermaid`, ...FLOWCHART.split('\n').map((line) => indent + line), `${indent}\`\`\``].join('\n');
		expect(extractAnswer(indented('   '))).toBe(FLOWCHART);
		expect(extractAnswer(indented('    '))).toBe(FLOWCHART);
		expect(readAnswer(indented('    ')).kind).toBe('gui');
	});

	it('reads an unclosed block to the end (an answer cut short)', () => {
		expect(extractAnswer(`Here:\n\`\`\`mermaid\n${FLOWCHART}\n`)).toBe(FLOWCHART);
	});

	it('takes the first ```json block when there is no ```mermaid block', () => {
		expect(extractAnswer('Here:\n```json\n{ "type": "flowchart" }\n```\nDone.')).toBe('{ "type": "flowchart" }');
	});

	it('prefers a ```mermaid block to an earlier ```json block', () => {
		expect(extractAnswer(`\`\`\`json\n{}\n\`\`\`\n\`\`\`mermaid\n${FLOWCHART}\n\`\`\``)).toBe(FLOWCHART);
	});

	it('keeps the %% lines and frontmatter right above an unfenced header', () => {
		const withInit = `%%{init: {"theme": "dark"}}%%\n${FLOWCHART}`;
		expect(extractAnswer(`Here:\n${withInit}`)).toBe(withInit);
		const withTitle = `---\ntitle: Orders\n---\n${FLOWCHART}`;
		expect(extractAnswer(`Here:\n${withTitle}`)).toBe(withTitle);
		const multiline = `%%{\n  init: {"theme": "dark"}\n}%%\n${FLOWCHART}`;
		expect(extractAnswer(`Here:\n${multiline}`), 'a directive over several lines').toBe(multiline);
		expect(extractAnswer(`Intro\n---\nMore text\n${FLOWCHART}`), 'a rule far above is not frontmatter').toBe(FLOWCHART);
	});

	it('reads the ```mermaid block inside an outer fence of another language', () => {
		expect(extractAnswer(`Here:\n\`\`\`\`markdown\n\`\`\`mermaid\n${FLOWCHART}\n\`\`\`\n\`\`\`\``)).toBe(FLOWCHART);
	});

	it('reads Mermaid in a fence mislabelled ```json as Mermaid', () => {
		expect(readAnswer(`\`\`\`json\n${FLOWCHART}\n\`\`\``).kind).toBe('gui');
	});

	it('reads a fence whose language is a name every object has (constructor)', () => {
		expect(extractAnswer(`\`\`\`constructor\n${FLOWCHART}\n\`\`\``)).toBe(FLOWCHART);
	});

	it('takes a fence with no language when there is no ```mermaid or ```json block', () => {
		expect(extractAnswer(`Here:\n\`\`\`\n${FLOWCHART}\n\`\`\`\nDone.`)).toBe(FLOWCHART);
	});

	it('skips an empty ```mermaid block for the next one with a diagram', () => {
		expect(extractAnswer(`\`\`\`mermaid\n\n\`\`\`\nNow the real one:\n\`\`\`mermaid\n${FLOWCHART}\n\`\`\``)).toBe(FLOWCHART);
	});

	it('does not take a ```mermaid line inside another fence as a block', () => {
		const text = `\`\`\`\`markdown\n\`\`\`mermaid\nmindmap\n\`\`\`\n\`\`\`\`\n\`\`\`mermaid\n${FLOWCHART}\n\`\`\``;
		expect(extractAnswer(text)).toBe(FLOWCHART);
	});

	it('does not read an inline ```mermaid``` in a sentence as a fence', () => {
		expect(extractAnswer(`\`\`\`mermaid\`\`\` is what you asked for:\n\`\`\`mermaid\n${FLOWCHART}\n\`\`\``)).toBe(FLOWCHART);
	});

	it('takes unfenced JSON out of the sentences around it', () => {
		const json = '{\n  "type": "flowchart"\n}';
		expect(extractAnswer(`Here is the JSON:\n${json}\nHope it helps.`)).toBe(json);
		expect(extractAnswer(`${json}\n\nHope it helps.`)).toBe(json);
		expect(extractAnswer(`Here:\n${json}\nYou can rename {labels}`), 'prose after the JSON that ends in a brace').toBe(json);
		expect(extractAnswer('{ "label": "a } b" }\nok'), 'braces inside strings').toBe('{ "label": "a } b" }');
		expect(extractAnswer('{ "label": "say \\" } " }\nok'), 'an escaped quote inside a string').toBe('{ "label": "say \\" } " }');
		expect(extractAnswer(json)).toBe(json);
	});

	it('reads ```mmd as Mermaid, and fences indented with tabs', () => {
		expect(extractAnswer(`\`\`\`mmd\n${FLOWCHART}\n\`\`\``)).toBe(FLOWCHART);
		const tabbed = ['1. Here:', '\t```mermaid', ...FLOWCHART.split('\n').map((line) => `\t${line}`), '\t```'].join('\n');
		expect(extractAnswer(tabbed)).toBe(FLOWCHART);
	});

	it('reads a fence of another language when what is inside starts with a Mermaid header', () => {
		expect(extractAnswer(`Sure:\n\`\`\`text\n${FLOWCHART}\n\`\`\`\nDone.`)).toBe(FLOWCHART);
		expect(extractAnswer('Run:\n```bash\nls\n```'), 'not a diagram').toBe('');
	});

	it('drops the sentences before an unfenced diagram, and keeps the diagram to its end (no guessing where it stops)', () => {
		expect(extractAnswer(`Here is your diagram:\n${FLOWCHART}`)).toBe(FLOWCHART);
		const sections = 'sequenceDiagram\nAlice->>Bob: Hi\n\nBob->>Alice: Hello';
		expect(extractAnswer(`Here:\n${sections}`), 'blank lines and unindented lines stay').toBe(sections);
		expect(extractAnswer(`${FLOWCHART}\n\nThis shows Start going to Done.`), 'sentences after it are seen in Preview only').toBe(`${FLOWCHART}\n\nThis shows Start going to Done.`);
		expect(extractAnswer('Sure!\n{Note: optional}\nflowchart TB\n    n1["A"]'), 'a brace line that is not JSON').toBe('flowchart TB\n    n1["A"]');
		expect(extractAnswer('```mermaid\n```\nflowchart TB\n    n1["A"]'), 'after an empty fence').toBe('flowchart TB\n    n1["A"]');
		expect(extractAnswer('Here:\nxychart-beta horizontal\n    bar [1, 2]')).toBe('xychart-beta horizontal\n    bar [1, 2]');
		expect(extractAnswer('Here:\ngitGraph LR:\n    commit')).toBe('gitGraph LR:\n    commit');
		expect(extractAnswer('Here:\nflowchart\n    A --> B'), 'a header with no direction').toBe('flowchart\n    A --> B');
		expect(extractAnswer('Here:\nblock-beta\n  a b'), 'other types').toBe('block-beta\n  a b');
		const mindmap = 'mindmap\n  root((Plan))\n    {{Idea}}';
		expect(extractAnswer(mindmap), 'a line starting with "{" inside Mermaid is not JSON').toBe(mindmap);
		expect(readAnswer(mindmap).kind).toBe('previewOnly');
	});

	it('takes the whole text, without blank lines around it, when there is no such block', () => {
		expect(extractAnswer(`\n\n${FLOWCHART}\n\n`)).toBe(FLOWCHART);
		expect(extractAnswer('  \n')).toBe('');
		expect(extractAnswer('﻿graph TD; A-->B')).toBe('graph TD; A-->B');
	});
});

describe('readAnswer', () => {
	it('is empty for nothing or blanks', () => {
		expect(readAnswer('')).toEqual({ kind: 'empty' });
		expect(readAnswer(' \n\t\n')).toEqual({ kind: 'empty' });
	});

	it('reads a ```json block as JSON only, never as Preview only Mermaid', () => {
		expect(readAnswer('```json\n[{ "type": "flowchart" }]\n```')).toEqual({ kind: 'invalid', reasons: [NOT_ONE_OBJECT] });
	});

	it('says why when the text has no diagram in it (only an empty block)', () => {
		expect(readAnswer('```mermaid\n```')).toEqual({ kind: 'invalid', reasons: [NO_DIAGRAM] });
		const json = '{ "type": "sequence", "nodes": [{ "id": "n1", "label": "A", "shape": "actor" }] }';
		expect(readAnswer(`\`\`\`mermaid\n\`\`\`\n\`\`\`json\n${json}\n\`\`\``).kind, 'a JSON block after an empty mermaid block').toBe('gui');
	});

	it('opens in the GUI the Mermaid the GUI writes, fenced or not', () => {
		for (const text of [FLOWCHART, `Here you go:\n\`\`\`mermaid\n${FLOWCHART}\n\`\`\``]) {
			const answer = readAnswer(text);
			expect(answer.kind === 'gui' && answer.diagram).toEqual({
				type: 'flowchart',
				direction: 'LR',
				nodes: [{ id: 'n1', label: 'Start', shape: 'rectangle' }, { id: 'n2', label: 'Done', shape: 'rectangle' }],
				links: [{ from: 'n1', to: 'n2', style: 'arrow', label: '' }],
			});
		}
	});

	it('opens Diagram JSON in the GUI, fenced or not', () => {
		const json = '{ "type": "sequence", "nodes": [{ "id": "n1", "label": "A", "shape": "actor" }], "links": [] }';
		for (const text of [json, `\`\`\`json\n${json}\n\`\`\``]) {
			const answer = readAnswer(text);
			expect(answer.kind === 'gui' && answer.diagram.nodes).toEqual([{ id: 'n1', label: 'A', shape: 'actor' }]);
		}
	});

	it('is Preview only for Mermaid the GUI does not write, keeping the text as it is and saying which line', () => {
		const answer = readAnswer('```mermaid\ngraph TD; A-->B\n```');
		expect(answer.kind).toBe('previewOnly');
		if (answer.kind !== 'previewOnly') return;
		expect(answer.source).toBe('graph TD; A-->B');
		expect(answer.problems[0]?.line).toBe(1);
		expect(answer.problems[0]?.message).toContain('Line 1');
	});

	it('finds no diagram in sentences alone (an AI that declined), and does not offer to insert them', () => {
		expect(readAnswer('Sorry, I cannot draw that.')).toEqual({ kind: 'invalid', reasons: [NO_DIAGRAM] });
		expect(readAnswer('I cannot draw this.\n{Note: sorry}'), 'braces in a sentence').toEqual({ kind: 'invalid', reasons: [NO_DIAGRAM] });
		expect(readAnswer('Here:\n{ "type": "flowchart", ').kind, 'JSON cut short still says why').toBe('invalid');
		expect(readAnswer('Here:\n{ "type": "flowchart", ')).not.toEqual({ kind: 'invalid', reasons: [NO_DIAGRAM] });
	});

	it('is Preview only for fenced text that does not draw (the drawing shows the error)', () => {
		expect(readAnswer('```mermaid\nnot a diagram\n```').kind).toBe('previewOnly');
	});

	it('is invalid, with reasons and no preview, for broken JSON and JSON the GUI cannot take', () => {
		const broken = readAnswer('{ "type": ');
		expect(broken.kind === 'invalid' && broken.reasons[0]).toContain('not valid JSON');
		const refused = readAnswer('{ "type": "flowchart", "direction": "LR", "nodes": [{ "id": "A", "label": "x", "shape": "blob" }], "links": [] }');
		expect(refused.kind === 'invalid' && refused.reasons).toEqual([
			expect.stringContaining('nodes[0].id'),
			expect.stringContaining('nodes[0].shape'),
		]);
	});
});

describe('the prompt pasted back instead of the answer', () => {
	const prompt = `${aiPrompt(diagramDefinition('flowchart'), 'TB')}A login flow`;

	it('is not opened (its example is not the AI\'s answer), and is not put in the field from the clipboard', () => {
		expect(readAnswer(prompt)).toEqual({ kind: 'invalid', reasons: [PROMPT_NOT_ANSWER] });
		expect(looksLikeAnswer(prompt)).toBe(false);
	});

	it('takes the answer that follows the prompt when the whole exchange is pasted', () => {
		const exchange = `${prompt}\n\nAssistant:\n\`\`\`mermaid\n${FLOWCHART}\n\`\`\``;
		expect(extractAnswer(exchange)).toBe(FLOWCHART);
		expect(readAnswer(exchange).kind).toBe('gui');
		expect(looksLikeAnswer(exchange)).toBe(true);
		// A chat copied as text loses the fences of the answer.
		expect(readAnswer(`${prompt}\n\nAssistant:\n${FLOWCHART}`).kind).toBe('gui');
		// The request typed on the line after the prompt is still the prompt.
		expect(readAnswer(`${prompt}\nwith three steps`)).toEqual({ kind: 'invalid', reasons: [PROMPT_NOT_ANSWER] });
	});
});

describe('looksLikeAnswer', () => {
	it('fills the field only with text that looks like an answer, not with anything else on the clipboard', () => {
		expect(looksLikeAnswer(`Here:\n\`\`\`mermaid\n${FLOWCHART}\n\`\`\``)).toBe(true);
		expect(looksLikeAnswer(FLOWCHART)).toBe(true);
		expect(looksLikeAnswer('graph TD; A-->B')).toBe(true);
		expect(looksLikeAnswer('{ "type": "flowchart" }')).toBe(true);
		expect(looksLikeAnswer('```json\n{ "type": "mindmap", "nodes": [] }\n```')).toBe(true);
		expect(looksLikeAnswer('{ "type": "service_account", "private_key": "-----BEGIN PRIVATE KEY-----" }'), 'a key file').toBe(false);
		expect(looksLikeAnswer('```json\n{ "token": "abc" }\n```'), 'a JSON config in a fence').toBe(false);
		expect(looksLikeAnswer('hunter2')).toBe(false);
		expect(looksLikeAnswer('graph: token=sk-secret'), 'a word that only looks like a header').toBe(false);
		expect(looksLikeAnswer('graph api key sk-secret'), 'a header word without a direction').toBe(false);
		expect(looksLikeAnswer('pie is my password hunter2'), 'pie followed by anything').toBe(false);
		expect(answerToPrefill(`Notes\npassword: hunter2\n\`\`\`mermaid\n${FLOWCHART}\n\`\`\``), 'only the diagram goes in the field').toBe(FLOWCHART);
		expect(answerToPrefill(`%%{init: {"theme": "dark"}}%%\n${FLOWCHART}`), 'the same answers a hand paste reads').toBe(`%%{init: {"theme": "dark"}}%%\n${FLOWCHART}`);
		expect(looksLikeAnswer('classDiagram\n    class A'), 'other Mermaid types').toBe(true);
		expect(looksLikeAnswer('{"apiKey": "sk-secret"}'), 'JSON that is not a Diagram JSON').toBe(false);
		expect(looksLikeAnswer('Run:\n```bash\nexport TOKEN=abc\n```'), 'a fence that is not mermaid or json').toBe(false);
		expect(looksLikeAnswer(`flowchart TB\n${'    n1["A"]\n'.repeat(20_000)}`), 'too long to read on open').toBe(false);
		expect(looksLikeAnswer('Meeting at 3pm')).toBe(false);
		expect(looksLikeAnswer('  ')).toBe(false);
	});
});

describe('shortReasons', () => {
	it('keeps the first three and counts the rest', () => {
		expect(shortReasons(['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
		expect(shortReasons(['a', 'b', 'c', 'd', 'e'])).toEqual(['a', 'b', 'c', '…and 2 more.']);
	});
});
