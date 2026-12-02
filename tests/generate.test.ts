import { describe, expect, it } from 'vitest';
import { type Diagram, pickDirection } from '../src/core/diagram';
import { FLOWCHART } from '../src/core/diagrams/flowchart';
import { MINDMAP } from '../src/core/diagrams/mindmap';
import { SEQUENCE } from '../src/core/diagrams/sequence';
import { STATE } from '../src/core/diagrams/state';
import { generateMermaid, toCodeBlock } from '../src/core/generate';
import { escapeText, quoteLabel } from '../src/core/label';

function flowchart(partial: Partial<Diagram>): Diagram {
	return { type: 'flowchart', direction: 'TB', nodes: [], links: [], ...partial };
}

describe('generateMermaid', () => {
	it('writes nodes and a link under the header', () => {
		const source = generateMermaid(flowchart({
			direction: 'LR',
			nodes: [
				{ id: 'n1', label: 'Start', shape: 'rectangle' },
				{ id: 'n2', label: 'Done', shape: 'stadium' },
			],
			links: [{ from: 'n1', to: 'n2', style: 'arrow', label: '' }],
		}));

		expect(source).toBe([
			'flowchart LR',
			'    n1["Start"]',
			'    n2(["Done"])',
			'    n1 --> n2',
		].join('\n'));
	});

	it.each(['TB', 'LR', 'BT', 'RL'])('writes direction %s in the header', (direction) => {
		const source = generateMermaid(flowchart({ direction, nodes: [{ id: 'n1', label: 'A', shape: 'rectangle' }] }));
		expect(source.split('\n')[0]).toBe(`flowchart ${direction}`);
	});

	it.each([
		['rectangle', 'n1["A"]'],
		['rounded', 'n1("A")'],
		['diamond', 'n1{"A"}'],
		['circle', 'n1(("A"))'],
		['stadium', 'n1(["A"])'],
	])('writes the %s shape', (shape, line) => {
		const source = generateMermaid(flowchart({ nodes: [{ id: 'n1', label: 'A', shape }] }));
		expect(source.split('\n')[1]).toBe(`    ${line}`);
	});

	it.each([
		['arrow', '', 'n1 --> n2'],
		['dotted', '', 'n1 -.-> n2'],
		['thick', '', 'n1 ==> n2'],
		['line', '', 'n1 --- n2'],
		['arrow', 'yes', 'n1 -->|"yes"| n2'],
		['dotted', 'maybe', 'n1 -.->|"maybe"| n2'],
		['thick', 'sure', 'n1 ==>|"sure"| n2'],
		['line', 'tie', 'n1 ---|"tie"| n2'],
	])('writes a %s link labelled "%s"', (style, label, line) => {
		const source = generateMermaid(flowchart({
			nodes: [
				{ id: 'n1', label: 'A', shape: 'rectangle' },
				{ id: 'n2', label: 'B', shape: 'rectangle' },
			],
			links: [{ from: 'n1', to: 'n2', style, label }],
		}));
		expect(source.split('\n')[3]).toBe(`    ${line}`);
	});

	it('keeps the spaces around a link label', () => {
		const source = generateMermaid(flowchart({
			nodes: [{ id: 'n1', label: 'A', shape: 'rectangle' }],
			links: [{ from: 'n1', to: 'n1', style: 'arrow', label: '  yes  ' }],
		}));
		expect(source.split('\n')[2]).toBe('    n1 -->|"  yes  "| n1');
	});

	it('treats a whitespace-only link label as no label', () => {
		const source = generateMermaid(flowchart({
			nodes: [{ id: 'n1', label: 'A', shape: 'rectangle' }],
			links: [{ from: 'n1', to: 'n1', style: 'arrow', label: '   ' }],
		}));
		expect(source.split('\n')[2]).toBe('    n1 --> n1');
	});

	it('keeps an empty node label drawable', () => {
		const source = generateMermaid(flowchart({ nodes: [{ id: 'n1', label: '', shape: 'circle' }] }));
		expect(source.split('\n')[1]).toBe('    n1((" "))');
	});

	it('escapes labels on nodes and links', () => {
		const source = generateMermaid(flowchart({
			nodes: [{ id: 'n1', label: 'say "hi"', shape: 'rectangle' }],
			links: [{ from: 'n1', to: 'n1', style: 'arrow', label: 'a|b' }],
		}));
		expect(source).toBe([
			'flowchart TB',
			'    n1["say #quot;hi#quot;"]',
			'    n1 -->|"a#124;b"| n1',
		].join('\n'));
	});

	it('rejects an unknown diagram type, shape or link style', () => {
		expect(() => generateMermaid(flowchart({ type: 'pie' }))).toThrow('Unknown diagram type: pie');
		expect(() => generateMermaid(flowchart({ nodes: [{ id: 'n1', label: 'A', shape: 'hexagon' }] })))
			.toThrow('Unknown node shape: hexagon');
		expect(() => generateMermaid(flowchart({
			nodes: [{ id: 'n1', label: 'A', shape: 'rectangle' }],
			links: [{ from: 'n1', to: 'n1', style: 'wavy', label: '' }],
		}))).toThrow('Unknown link style: wavy');
	});

	it('covers every shape and link style the flowchart definition offers', () => {
		expect(FLOWCHART.shapes.map((s) => s.id)).toEqual(['rectangle', 'rounded', 'diamond', 'circle', 'stadium']);
		expect(FLOWCHART.links.map((l) => l.id)).toEqual(['arrow', 'dotted', 'thick', 'line']);
		expect(FLOWCHART.directions?.map((d) => d.id)).toEqual(['TB', 'LR', 'BT', 'RL']);
	});
});

function sequence(partial: Partial<Diagram>): Diagram {
	return { type: 'sequence', direction: '', nodes: [], links: [], ...partial };
}

function state(partial: Partial<Diagram>): Diagram {
	return { type: 'state', direction: 'TB', nodes: [], links: [], ...partial };
}

describe('generateMermaid for a sequence diagram', () => {
	const people = [
		{ id: 'n1', label: 'Alice', shape: 'participant' },
		{ id: 'n2', label: 'Bob', shape: 'actor' },
	];

	it('writes participants and messages without a direction', () => {
		const source = generateMermaid(sequence({
			nodes: people,
			links: [
				{ from: 'n1', to: 'n2', style: 'solid', label: 'Hello' },
				{ from: 'n2', to: 'n1', style: 'dotted', label: 'Hi' },
			],
		}));

		expect(source).toBe([
			'sequenceDiagram',
			'    participant n1 as Alice',
			'    actor n2 as Bob',
			'    n1 ->> n2: Hello',
			'    n2 -->> n1: Hi',
		].join('\n'));
	});

	it('drops the spaces around a participant name, which would end the line in spaces', () => {
		const source = generateMermaid(sequence({ nodes: [{ id: 'n1', label: ' Alice ', shape: 'participant' }] }));
		expect(source.split('\n')[1]).toBe('    participant n1 as Alice');
	});

	it('ignores a direction left on the diagram', () => {
		expect(generateMermaid(sequence({ direction: 'LR', nodes: people })).split('\n')[0]).toBe('sequenceDiagram');
	});

	it.each([
		['solid', 'n1 ->> n2: go'],
		['dotted', 'n1 -->> n2: go'],
		['solidLine', 'n1 -> n2: go'],
		['dottedLine', 'n1 --> n2: go'],
		['cross', 'n1 -x n2: go'],
		['async', 'n1 -) n2: go'],
	])('writes a %s message', (style, line) => {
		const source = generateMermaid(sequence({ nodes: people, links: [{ from: 'n1', to: 'n2', style, label: 'go' }] }));
		expect(source.split('\n')[3]).toBe(`    ${line}`);
	});

	it.each(['', '   '])('keeps the colon of a message labelled %j', (label) => {
		const source = generateMermaid(sequence({ nodes: people, links: [{ from: 'n1', to: 'n2', style: 'solid', label }] }));
		expect(source.split('\n')[3]).toBe('    n1 ->> n2:');
	});

	it('escapes labels without quoting them', () => {
		const source = generateMermaid(sequence({
			nodes: [{ id: 'n1', label: 'say "hi"; #1', shape: 'participant' }],
			links: [{ from: 'n1', to: 'n1', style: 'solid', label: 'a;b #2 c:d\nnext' }],
		}));
		expect(source).toBe([
			'sequenceDiagram',
			'    participant n1 as say #quot;hi#quot;#59; #35;1',
			'    n1 ->> n1: a#59;b #35;2 c#58;d<br>next',
		].join('\n'));
	});

	it.each(['', '   '])('keeps a participant labelled %j drawable', (label) => {
		const source = generateMermaid(sequence({ nodes: [{ id: 'n1', label, shape: 'actor' }] }));
		expect(source.split('\n')[1]).toBe('    actor n1 as #32;');
	});

	it('offers boxes and stick figures, and six kinds of message', () => {
		expect(SEQUENCE.shapes.map((s) => s.id)).toEqual(['participant', 'actor']);
		expect(SEQUENCE.links.map((l) => l.id)).toEqual(['solid', 'dotted', 'solidLine', 'dottedLine', 'cross', 'async']);
		expect(SEQUENCE.directions).toBeUndefined();
	});
});

describe('generateMermaid for a state diagram', () => {
	const states = [
		{ id: 'n1', label: 'Idle', shape: 'state' },
		{ id: 'n2', label: 'Ready?', shape: 'choice' },
	];

	it('writes the direction on its own line, then states and transitions', () => {
		const source = generateMermaid(state({
			direction: 'LR',
			nodes: states,
			links: [
				{ from: '[*]', to: 'n1', style: 'transition', label: '' },
				{ from: 'n1', to: 'n2', style: 'transition', label: 'check' },
				{ from: 'n2', to: '[*]', style: 'transition', label: 'yes' },
			],
		}));

		expect(source).toBe([
			'stateDiagram-v2',
			'    direction LR',
			'    state "Idle" as n1',
			'    state n2 <<choice>>',
			'    [*] --> n1',
			'    n1 --> n2 : check',
			'    n2 --> [*] : yes',
		].join('\n'));
	});

	it.each(['TB', 'LR', 'BT', 'RL'])('writes direction %s', (direction) => {
		const source = generateMermaid(state({ direction, nodes: states }));
		expect(source.split('\n').slice(0, 2)).toEqual(['stateDiagram-v2', `    direction ${direction}`]);
	});

	it('leaves out the colon of a transition without a label', () => {
		const source = generateMermaid(state({ nodes: states, links: [{ from: 'n1', to: 'n1', style: 'transition', label: '  ' }] }));
		expect(source.split('\n')[4]).toBe('    n1 --> n1');
	});

	it('escapes labels on states and transitions', () => {
		const source = generateMermaid(state({
			nodes: [{ id: 'n1', label: 'say "hi" {x}', shape: 'state' }],
			links: [{ from: 'n1', to: 'n1', style: 'transition', label: 'a;b #1 c:d\nnext' }],
		}));
		expect(source.split('\n').slice(2)).toEqual([
			'    state "say #quot;hi#quot; #123;x#125;" as n1',
			'    n1 --> n1 : a#59;b #35;1 c#58;d<br>next',
		]);
	});

	it.each(['', '   '])('keeps a state labelled %j drawable', (label) => {
		const source = generateMermaid(state({ nodes: [{ id: 'n1', label, shape: 'state' }] }));
		expect(source.split('\n')[2]).toBe('    state "#32;" as n1');
	});

	it('offers plain and choice states, one transition, and start and end points', () => {
		expect(STATE.shapes.map((s) => s.id)).toEqual(['state', 'choice']);
		expect(STATE.links.map((l) => l.id)).toEqual(['transition']);
		expect(STATE.directions?.map((d) => d.id)).toEqual(['TB', 'LR', 'BT', 'RL']);
		expect(STATE.linkEnds).toEqual({ from: [{ id: '[*]', name: 'Start [*]' }], to: [{ id: '[*]', name: 'End [*]' }] });
	});
});

function mindmap(nodes: Diagram['nodes']): Diagram {
	return { type: 'mindmap', direction: '', nodes, links: [] };
}

describe('generateMermaid for a mind map', () => {
	it('writes the tree depth first, two spaces deeper for each level', () => {
		const source = generateMermaid(mindmap([
			{ id: 'n1', label: 'Plan', shape: 'circle' },
			{ id: 'n2', label: 'Goals', shape: 'default', parent: 'n1' },
			{ id: 'n3', label: 'Risks', shape: 'default', parent: 'n1' },
			{ id: 'n4', label: 'Ship 0.1', shape: 'rounded', parent: 'n2' },
			{ id: 'n5', label: 'Late', shape: 'bang', parent: 'n3' },
		]));

		expect(source).toBe([
			'mindmap',
			'    n1(("Plan"))',
			'      n2(-"Goals"-)',
			'        n4("Ship 0.1")',
			'      n3(-"Risks"-)',
			'        n5))"Late"((',
		].join('\n'));
	});

	it('keeps the children of a topic in the order of the nodes, wherever they are listed', () => {
		const source = generateMermaid(mindmap([
			{ id: 'n3', label: 'C', shape: 'default', parent: 'n1' },
			{ id: 'n1', label: 'Root', shape: 'default' },
			{ id: 'n4', label: 'A', shape: 'default', parent: 'n1' },
			{ id: 'n2', label: 'B', shape: 'default', parent: 'n1' },
		]));
		expect(source.split('\n').slice(1)).toEqual([
			'    n1(-"Root"-)',
			'      n3(-"C"-)',
			'      n4(-"A"-)',
			'      n2(-"B"-)',
		]);
	});

	it.each([
		['default', 'n1(-"A"-)'],
		['square', 'n1["A"]'],
		['rounded', 'n1("A")'],
		['circle', 'n1(("A"))'],
		['bang', 'n1))"A"(('],
		['cloud', 'n1)"A"('],
		['hexagon', 'n1{{"A"}}'],
	])('writes the %s shape', (shape, line) => {
		expect(generateMermaid(mindmap([{ id: 'n1', label: 'A', shape }])).split('\n')[1]).toBe(`    ${line}`);
	});

	it.each([
		['(a) [b] {c}', '"(a) #91;b#93; #123;c#125;"'],
		['#1; x', '"#35;1#59; x"'],
		['say "hi"', '"say #quot;hi#quot;"'],
		['one\ntwo', '"one<br>two"'],
		['', '" "'],
	])('quotes and escapes the label %j', (label, quoted) => {
		expect(generateMermaid(mindmap([{ id: 'n1', label, shape: 'square' }])).split('\n')[1]).toBe(`    n1[${quoted}]`);
	});

	it.each([
		['no root', [{ id: 'n1', label: 'A', shape: 'default', parent: 'n2' }, { id: 'n2', label: 'B', shape: 'default', parent: 'n1' }], 'A tree needs exactly one root, but it has 0'],
		['two roots', [{ id: 'n1', label: 'A', shape: 'default' }, { id: 'n2', label: 'B', shape: 'default' }], 'A tree needs exactly one root, but it has 2'],
		['a missing parent', [{ id: 'n1', label: 'A', shape: 'default' }, { id: 'n2', label: 'B', shape: 'default', parent: 'n9' }], 'Unknown parent: n9'],
		['a cycle', [
			{ id: 'n1', label: 'A', shape: 'default' },
			{ id: 'n2', label: 'B', shape: 'default', parent: 'n3' },
			{ id: 'n3', label: 'C', shape: 'default', parent: 'n2' },
		], 'Not under the root (a loop of parents): n2, n3'],
	])('rejects a tree with %s', (_, nodes, message) => {
		expect(() => generateMermaid(mindmap(nodes))).toThrow(message);
	});

	it('writes only the header for a mind map without topics', () => {
		expect(generateMermaid(mindmap([]))).toBe('mindmap');
	});

	it('rejects links, which a tree cannot have', () => {
		expect(() => generateMermaid({
			...mindmap([{ id: 'n1', label: 'A', shape: 'default' }]),
			links: [{ from: 'n1', to: 'n1', style: 'arrow', label: '' }],
		})).toThrow('A tree has no links');
	});

	it('offers seven shapes and no direction', () => {
		expect(MINDMAP.shapes.map((s) => s.id)).toEqual(['default', 'square', 'rounded', 'circle', 'bang', 'cloud', 'hexagon']);
		expect(MINDMAP.directions).toBeUndefined();
		expect(pickDirection(MINDMAP, 'LR')).toBe('');
	});
});

describe('pickDirection', () => {
	it('keeps the preferred direction when the diagram offers it', () => {
		expect(pickDirection(STATE, 'RL')).toBe('RL');
		expect(pickDirection(FLOWCHART, 'BT')).toBe('BT');
	});

	it('falls back to the first direction the diagram offers', () => {
		expect(pickDirection(STATE, 'XX')).toBe('TB');
	});

	it('gives no direction for a diagram without one', () => {
		expect(pickDirection(SEQUENCE, 'LR')).toBe('');
	});
});

describe('escapeText', () => {
	it.each([
		['plain', 'plain'],
		['"x"', '#quot;x#quot;'],
		['a;b', 'a#59;b'],
		['#1', '#35;1'],
		['a:b', 'a#58;b'],
		['one\ntwo', 'one<br>two'],
		['one\r\ntwo', 'one<br>two'],
		['50% <b>', '50#37; #60;b#62;'],
		['```', '#96;#96;#96;'],
	])('escapes %j as %s', (label, escaped) => {
		expect(escapeText(label)).toBe(escaped);
	});
});

describe('quoteLabel', () => {
	it.each([
		['plain', '"plain"'],
		['"', '"#quot;"'],
		['[x]', '"#91;x#93;"'],
		['{x}', '"#123;x#125;"'],
		['a|b', '"a#124;b"'],
		['#1', '"#35;1"'],
		['a;b', '"a#59;b"'],
		['<b>', '"#60;b#62;"'],
		['a&b', '"a#38;b"'],
		['50%', '"50#37;"'],
		['`code`', '"#96;code#96;"'],
		['```', '"#96;#96;#96;"'],
		['one\ntwo', '"one<br>two"'],
		['one\r\ntwo', '"one<br>two"'],
		['#quot;', '"#35;quot#59;"'],
		['日本語 (ok)', '"日本語 (ok)"'],
	])('quotes %j as %s', (label, quoted) => {
		expect(quoteLabel(label)).toBe(quoted);
	});
});

describe('toCodeBlock', () => {
	it('makes the fence longer than any backtick run that starts a line inside, so the block does not close early', () => {
		expect(toCodeBlock('flowchart LR\n```\nx')).toBe('````mermaid\nflowchart LR\n```\nx\n````');
	});

	it('wraps the source in a mermaid fence', () => {
		expect(toCodeBlock('flowchart TB\n    n1["A"]')).toBe('```mermaid\nflowchart TB\n    n1["A"]\n```');
	});
});
