import { describe, expect, it } from 'vitest';
import type { Diagram } from '../src/core/diagram';
import { DIAGRAMS } from '../src/core/diagrams';
import { generateMermaid } from '../src/core/generate';
import { parseMermaid } from '../src/core/parse';

const TRICKY_LABELS = ['say "hi"', 'a|b', 'R&D: #1; 100%', '[x] {y} (z) <w>', '`tick`', '  padded  ', 'café 🎉', '#quot;', '<br>'];

const flowchart: Diagram = {
	type: 'flowchart',
	direction: 'LR',
	nodes: [
		{ id: 'n1', label: 'Start', shape: 'rectangle' },
		{ id: 'n2', label: '', shape: 'circle' },
		{ id: 'n4', label: 'Pick (one)', shape: 'diamond' },
		{ id: 'n3', label: 'Done', shape: 'stadium' },
		{ id: 'n5', label: 'Soft', shape: 'rounded' },
	],
	links: [
		{ from: 'n1', to: 'n2', style: 'arrow', label: '' },
		{ from: 'n2', to: 'n4', style: 'dotted', label: 'go' },
		{ from: 'n4', to: 'n3', style: 'thick', label: '  yes  ' },
		{ from: 'n4', to: 'n4', style: 'line', label: 'a|b' },
	],
};

const sequence: Diagram = {
	type: 'sequence',
	direction: '',
	nodes: [
		{ id: 'n1', label: 'Client', shape: 'participant' },
		{ id: 'n2', label: '', shape: 'actor' },
	],
	links: ['solid', 'dotted', 'solidLine', 'dottedLine', 'cross', 'async'].map((style, i) => ({
		from: i % 2 ? 'n2' : 'n1',
		to: i % 2 ? 'n1' : 'n2',
		style,
		label: i === 0 ? '' : `ping: #${i};`,
	})),
};

const state: Diagram = {
	type: 'state',
	direction: 'BT',
	nodes: [
		{ id: 'n1', label: 'Waiting', shape: 'state' },
		{ id: 'n2', label: '', shape: 'choice' },
		{ id: 'n3', label: '', shape: 'state' },
	],
	links: [
		{ from: '[*]', to: 'n1', style: 'transition', label: '' },
		{ from: 'n1', to: 'n2', style: 'transition', label: 'pay: now' },
		{ from: 'n2', to: '[*]', style: 'transition', label: '' },
		{ from: '[*]', to: '[*]', style: 'transition', label: 'skip' },
	],
};

const mindmap: Diagram = {
	type: 'mindmap',
	direction: '',
	nodes: [
		{ id: 'n1', label: 'Root', shape: 'default' },
		{ id: 'n2', label: 'Branch', shape: 'square', parent: 'n1' },
		{ id: 'n5', label: 'Leaf (deep)', shape: 'bang', parent: 'n2' },
		{ id: 'n6', label: '', shape: 'cloud', parent: 'n2' },
		{ id: 'n3', label: 'Other', shape: 'hexagon', parent: 'n1' },
		{ id: 'n4', label: 'Round', shape: 'rounded', parent: 'n3' },
		{ id: 'n7', label: 'Circle', shape: 'circle', parent: 'n1' },
	],
	links: [],
};

/** 生成 → 読み取り → 生成。 */
function roundTrip(diagram: Diagram): { first: string; parsed: Diagram | null; second: string | null } {
	const first = generateMermaid(diagram);
	const parsed = parseMermaid(first);
	return { first, parsed, second: parsed && generateMermaid(parsed) };
}

describe('parseMermaid round trip', () => {
	it.each([
		['a flowchart', flowchart],
		['a sequence diagram', sequence],
		['a state diagram with [*]', state],
		['a mind map three levels deep', mindmap],
	])('reads back %s as the same diagram', (_, diagram) => {
		const { first, parsed, second } = roundTrip(diagram);
		expect(second).toBe(first);
		expect(parsed).toEqual(diagram);
	});

	it.each(DIAGRAMS.map((definition) => [definition.id]))('keeps every tricky label in a %s', (type) => {
		const definition = DIAGRAMS.find((d) => d.id === type);
		if (!definition) throw new Error(type);
		const nodes = TRICKY_LABELS.map((label, i) => ({
			id: `n${i + 1}`,
			label,
			shape: definition.shapes[0].id,
			...(definition.structure === 'tree' && i > 0 ? { parent: 'n1' } : {}),
		}));
		const links = definition.structure === 'graph'
			? TRICKY_LABELS.map((label) => ({ from: 'n1', to: 'n2', style: definition.links[0].id, label }))
			: [];
		const diagram: Diagram = { type, direction: definition.directions?.[0].id ?? '', nodes, links };
		const { first, second } = roundTrip(diagram);
		expect(second).toBe(first);
	});

	it('restores escaped characters in a label', () => {
		const parsed = parseMermaid('flowchart TB\n    n1["#quot;q#quot; #35;1#59; #60;br#62;"]');
		expect(parsed?.nodes).toEqual([{ id: 'n1', label: '"q" #1; <br>', shape: 'rectangle' }]);
	});

	it('restores the shape of each node and the style of each link', () => {
		expect(parseMermaid('flowchart RL\n    n1(("A"))\n    n2(["B"])\n    n1 -.->|"x"| n2')).toEqual({
			type: 'flowchart',
			direction: 'RL',
			nodes: [{ id: 'n1', label: 'A', shape: 'circle' }, { id: 'n2', label: 'B', shape: 'stadium' }],
			links: [{ from: 'n1', to: 'n2', style: 'dotted', label: 'x' }],
		});
		expect(parseMermaid('sequenceDiagram\n    actor n1 as Me\n    n1 -->> n1:')?.links).toEqual([{ from: 'n1', to: 'n1', style: 'dotted', label: '' }]);
		expect(parseMermaid('mindmap\n    n1))"Boom"((\n      n2)"Puff"(')?.nodes).toEqual([
			{ id: 'n1', label: 'Boom', shape: 'bang' },
			{ id: 'n2', label: 'Puff', shape: 'cloud', parent: 'n1' },
		]);
	});

	it('allows trailing spaces and blank lines', () => {
		const source = generateMermaid(flowchart);
		const loose = `\n${source.split('\n').map((line) => `${line}  `).join('\n\n')}\n\n`;
		expect(parseMermaid(loose)).toEqual(flowchart);
		expect(parseMermaid(source.replace(/\n/g, '\r\n'))).toEqual(flowchart);
	});
});

describe('parseMermaid refuses what the GUI did not write', () => {
	it.each([
		['a hand-written flowchart', 'graph TD; A-->B'],
		['a hand-written flowchart on lines', 'flowchart TD\n    A[Start] --> B[Done]'],
		['labels without quotes', 'flowchart TB\n    n1[Start]'],
		['a hand-written sequence diagram', 'sequenceDiagram\n    Alice->>Bob: Hi'],
		['a hand-written state diagram', 'stateDiagram-v2\n    [*] --> Idle'],
		['a hand-written mind map', 'mindmap\n  root((Root))\n    Child'],
		['another diagram type', 'pie\n    "Dogs" : 3'],
		['an empty block', ''],
		['a header with no nodes', 'flowchart TB'],
		['a header the GUI does not write', 'flowchart TD\n    n1["A"]'],
		['an unknown direction', 'flowchart XY\n    n1["A"]'],
		['a state diagram without its direction line', 'stateDiagram-v2\n    state "A" as n1'],
		['Mermaid frontmatter', '---\ntitle: x\n---\nflowchart TB\n    n1["A"]'],
		['a directive', '%%{init: {"theme": "dark"}}%%\nflowchart TB\n    n1["A"]'],
		['a comment line', 'flowchart TB\n    %% note\n    n1["A"]'],
		['a line added by hand', 'flowchart TB\n    n1["A"]\n    n2["B"]\n    n1 --> n2\n    n2 --> n3'],
		['a link to an unknown node', 'flowchart TB\n    n1["A"]\n    n1 --> n9'],
		['an id the GUI does not give', 'flowchart TB\n    a1["A"]'],
		['an id too long for the GUI to count on from', 'flowchart TB\n    n99999999999999999999["A"]'],
		['an id starting with zero', 'flowchart TB\n    n0["A"]'],
		['a repeated id', 'flowchart TB\n    n1["A"]\n    n1["B"]'],
		['a shape the GUI does not write', 'flowchart TB\n    n1[["A"]]'],
		['a link style the GUI does not write', 'flowchart TB\n    n1["A"]\n    n1 --o n1'],
		['a node after the links', 'flowchart TB\n    n1["A"]\n    n1 --> n1\n    n2["B"]'],
		['tabs instead of spaces', 'flowchart TB\n\tn1["A"]'],
		['a different indent', 'flowchart TB\n  n1["A"]'],
		['a raw quote in a label', 'flowchart TB\n    n1["say "hi""]'],
		['an escape the GUI does not write', 'flowchart TB\n    n1["a#32;b"]'],
		['half of a surrogate pair', 'sequenceDiagram\n    participant n1 as #55357;x'],
		['an unescaped colon in a message', 'sequenceDiagram\n    participant n1 as A\n    n1 ->> n1: a: b'],
		['[*] where a state diagram does not allow it', 'flowchart TB\n    n1["A"]\n    [*] --> n1'],
		['two mind map roots', 'mindmap\n    n1(-"A"-)\n    n2(-"B"-)'],
		['a mind map that skips a level', 'mindmap\n    n1(-"A"-)\n        n2(-"B"-)'],
		['an odd mind map indent', 'mindmap\n    n1(-"A"-)\n     n2(-"B"-)'],
		['a line break in a node label, which the one-line label field cannot hold', 'flowchart TB\n    n1["two<br>lines"]'],
		['a line break in a link label', 'flowchart TB\n    n1["A"]\n    n1 -->|"two<br>lines"| n1'],
		['a line break in a participant name', 'sequenceDiagram\n    participant n1 as two<br>lines'],
		['a mind map topic without an id', 'mindmap\n    n1(-"A"-)\n      Child'],
	])('refuses %s', (_, source) => {
		expect(parseMermaid(source)).toBeNull();
	});
});
