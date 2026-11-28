import { describe, expect, it } from 'vitest';
import type { Diagram } from '../src/core/diagram';
import { FLOWCHART } from '../src/core/diagrams/flowchart';
import { generateMermaid, quoteLabel, toCodeBlock } from '../src/core/generate';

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
		expect(FLOWCHART.directions.map((d) => d.id)).toEqual(['TB', 'LR', 'BT', 'RL']);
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
	it('wraps the source in a mermaid fence', () => {
		expect(toCodeBlock('flowchart TB\n    n1["A"]')).toBe('```mermaid\nflowchart TB\n    n1["A"]\n```');
	});
});
