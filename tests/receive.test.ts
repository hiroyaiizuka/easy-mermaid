import { describe, expect, it } from 'vitest';
import { generateMermaid } from '../src/core/generate';
import { parseMermaid } from '../src/core/parse';
import { receiveDiagram } from '../src/core/receive';

const FLOWCHART = [
	'flowchart LR',
	'    n1(["Start"])',
	'    n2{"OK?"}',
	'    n3["Done"]',
	'    n1 --> n2',
	'    n2 -->|"yes"| n3',
].join('\n');

const SEQUENCE = [
	'sequenceDiagram',
	'    participant n1 as Alice',
	'    actor n2 as Bob',
	'    n1 ->> n2: Hello',
	'    n2 -->> n1:',
].join('\n');

const STATE = [
	'stateDiagram-v2',
	'    direction TB',
	'    state "Idle" as n1',
	'    state n2 <<choice>>',
	'    [*] --> n1',
	'    n1 --> n2 : check',
	'    n2 --> [*]',
].join('\n');

const MINDMAP = [
	'mindmap',
	'    n1(-"Plan"-)',
	'      n2["Goals"]',
	'        n3(("Ship"))',
	'      n4{{"Risks"}}',
].join('\n');

/** 断った理由の、行と欄と文だけ（比べやすくする）。 */
function refusal(input: string): { line?: number; field?: string; message: string }[] {
	const reception = receiveDiagram(input);
	if (reception.status !== 'refused') throw new Error(`expected a refusal, got ${reception.status}`);
	return reception.problems.map(({ line, field, message }) => ({ ...(line === undefined ? {} : { line }), ...(field === undefined ? {} : { field }), message }));
}

describe('receiveDiagram with Mermaid text', () => {
	it.each([
		['flowchart', FLOWCHART],
		['sequence', SEQUENCE],
		['state', STATE],
		['mindmap', MINDMAP],
	])('opens a %s the GUI wrote, and parseMermaid agrees', (type, source) => {
		const reception = receiveDiagram(source);
		expect(reception).toMatchObject({ status: 'ok', format: 'mermaid', source, diagram: { type } });
		expect(parseMermaid(source)).toEqual(reception.status === 'ok' ? reception.diagram : null);
	});

	it('reads the nodes and links back', () => {
		expect(receiveDiagram(STATE)).toMatchObject({
			status: 'ok',
			diagram: {
				type: 'state',
				direction: 'TB',
				nodes: [{ id: 'n1', label: 'Idle', shape: 'state' }, { id: 'n2', label: '', shape: 'choice' }],
				links: [
					{ from: '[*]', to: 'n1', style: 'transition', label: '' },
					{ from: 'n1', to: 'n2', style: 'transition', label: 'check' },
					{ from: 'n2', to: '[*]', style: 'transition', label: '' },
				],
			},
		});
	});

	it('names the first line when no diagram type starts that way, and lists the first lines the GUI writes', () => {
		const reception = receiveDiagram('graph TD; A-->B');
		expect(reception).toEqual({
			status: 'refused',
			format: 'mermaid',
			problems: [{
				line: 1,
				message: 'Line 1 is not a first line the GUI writes.',
				expected: ['flowchart TB', 'flowchart LR', 'flowchart BT', 'flowchart RL', 'sequenceDiagram', 'stateDiagram-v2', 'mindmap'],
			}],
		});
	});

	it('counts blank lines when it names a line', () => {
		expect(refusal(`\n\n${FLOWCHART.replace('n3["Done"]', 'n3[Done]')}`)).toEqual([
			{ line: 6, message: 'Line 6 matches no flowchart node line or link line.' },
		]);
		expect(refusal(FLOWCHART.replace('\n    n1 --> n2', '\n\n\n    n1 --> n9'))).toEqual([
			{ line: 7, message: 'Line 7 links to "n9", which is not the id of a node line.' },
		]);
	});

	it('lists the line forms of the diagram type when a line matches none', () => {
		const reception = receiveDiagram('sequenceDiagram\n    Alice->>Bob: Hi');
		expect(reception.status === 'refused' && reception.problems[0]?.expected).toEqual([
			'Box: participant n1 as Label',
			'Stick figure: actor n1 as Label',
			'Arrow: n1 ->> n2: Label',
			'Dotted arrow: n1 -->> n2: Label',
			'Line: n1 -> n2: Label',
			'Dotted line: n1 --> n2: Label',
			'Cross: n1 -x n2: Label',
			'Open arrow (async): n1 -) n2: Label',
		]);
	});

	it.each([
		['an id that is not n1, n2, …', 'flowchart TB\n    A["Start"]', 2, 'Line 2 uses the id "A". The GUI opens only ids n1, n2, n3, … (n and a number from 1 that does not start with 0, up to 9 digits).'],
		['a repeated id', 'flowchart TB\n    n1["A"]\n    n1["B"]', 3, 'Line 3 uses the id n1 again. Each node needs its own id.'],
		['a node after a link', 'flowchart TB\n    n1["A"]\n    n1 --> n1\n    n2["B"]', 4, 'Line 4 is a node line after a link line. Write every node line before the link lines.'],
		['a line break in a label', 'flowchart TB\n    n1["two<br>lines"]', 2, 'Line 2 has a line break (<br>) in a label. The GUI\'s label field holds one line.'],
		['a missing indent', 'flowchart TB\nn1["A"]', 2, 'Line 2 is not indented by 4 spaces. Every line after the first line starts with 4 spaces.'],
		['a wrong state direction line', 'stateDiagram-v2\n    direction TD\n    state "A" as n1', 2, 'Line 2 is not the direction line the GUI writes after the first line.'],
		['a [*] outside a state diagram', 'flowchart TB\n    n1["A"]\n    [*] --> n1', 3, 'Line 3 links from "[*]", which is not the id of a node line.'],
		['a second mind map root', 'mindmap\n    n1(-"A"-)\n    n2(-"B"-)', 3, 'Line 3 is a second root. A mind map has one root topic, on the first line after the header.'],
		['a mind map level skipped', 'mindmap\n    n1(-"A"-)\n        n2(-"B"-)', 3, 'Line 3 is indented more than one level below the topic above it.'],
		['an odd mind map indent', 'mindmap\n    n1(-"A"-)\n     n2(-"B"-)', 3, 'Line 3 is indented by 1 characters after the first 4 spaces. Each level of the tree adds 2 spaces.'],
		['a mind map topic without an id', 'mindmap\n    n1(-"A"-)\n      Child', 3, 'Line 3 matches no mind map topic line.'],
	])('refuses %s and names the line', (_, source, line, message) => {
		expect(refusal(source)[0]).toEqual({ line, message });
	});

	it('reports every broken line of a mind map, and keeps reading the topics under a broken one', () => {
		expect(refusal('mindmap\n    n1(-"A"-)\n     n2(-"B"-)\n      Child\n        n4(-"D"-)\n      n5(-"E"-)\n    n6(-"F"-)').map(({ line }) => line)).toEqual([3, 4, 7]);
		expect(refusal('mindmap\n    n1(-"A"-)\n       n2(-"B"-)\n        n3(-"C"-)').map(({ line }) => line), 'the line under a badly indented one is read as its child').toEqual([3]);
	});

	it('says what is wrong when no line is to blame', () => {
		expect(refusal('')).toEqual([{ message: 'The diagram is empty.' }]);
		expect(refusal('\n  \n')).toEqual([{ message: 'The diagram is empty.' }]);
		expect(refusal('flowchart TB')).toEqual([{ message: 'The diagram has no nodes.' }]);
		expect(refusal('stateDiagram-v2')).toEqual([{ message: 'The diagram ends after line 1. The next line gives the direction.' }]);
	});

	it('also checks the ids of the lines it could read when another line matches no form', () => {
		expect(refusal('flowchart TB\n    A["Start"]\n    n2[Done]\n    A --> n2')).toEqual([
			{ line: 2, message: 'Line 2 uses the id "A". The GUI opens only ids n1, n2, n3, … (n and a number from 1 that does not start with 0, up to 9 digits).' },
			{ line: 3, message: 'Line 3 matches no flowchart node line or link line.' },
		]);
	});

	it('reports every line that matches no form, not only the first', () => {
		expect(refusal('flowchart TB\n    n1["A"]\n    n1 --o n1\n    n1 <--> n1').map(({ line }) => line)).toEqual([3, 4]);
	});

	it('takes a lone carriage return as a line break, the way a part note is read', () => {
		expect(refusal('flowchart TB\n    n1["A\rB"]').map(({ line }) => line)).toEqual([3]);
	});

	it('never takes text starting with { as Mermaid through parseMermaid', () => {
		expect(parseMermaid('{"type":"flowchart","direction":"TB","nodes":[{"id":"n1","label":"A","shape":"rectangle"}]}')).toBeNull();
	});
});

describe('receiveDiagram with Diagram JSON', () => {
	const flowchartJson = {
		type: 'flowchart',
		direction: 'LR',
		nodes: [
			{ id: 'n1', label: 'Start', shape: 'stadium' },
			{ id: 'n2', label: 'OK?', shape: 'diamond' },
			{ id: 'n3', label: 'Done', shape: 'rectangle' },
		],
		links: [
			{ from: 'n1', to: 'n2', style: 'arrow', label: '' },
			{ from: 'n2', to: 'n3', style: 'arrow', label: 'yes' },
		],
	};

	it('turns a flowchart into the Mermaid the GUI writes', () => {
		const reception = receiveDiagram(JSON.stringify(flowchartJson));
		expect(reception).toEqual({ status: 'ok', format: 'json', diagram: flowchartJson, source: FLOWCHART });
	});

	it('accepts the fields that may be left out: direction without one, link labels, links, and the root\'s parent', () => {
		expect(receiveDiagram(JSON.stringify({
			type: 'sequence',
			nodes: [{ id: 'n1', label: 'Alice', shape: 'participant' }, { id: 'n2', label: 'Bob', shape: 'actor' }],
			links: [{ from: 'n1', to: 'n2', style: 'solid', label: 'Hello' }, { from: 'n2', to: 'n1', style: 'dotted' }],
		}))).toMatchObject({ status: 'ok', source: SEQUENCE });
		expect(receiveDiagram(JSON.stringify({
			type: 'mindmap',
			direction: '',
			nodes: [
				{ id: 'n1', label: 'Plan', shape: 'default', parent: null },
				{ id: 'n2', label: 'Goals', shape: 'square', parent: 'n1' },
				{ id: 'n4', label: 'Risks', shape: 'hexagon', parent: 'n1' },
				{ id: 'n3', label: 'Ship', shape: 'circle', parent: 'n2' },
			],
		}))).toMatchObject({ status: 'ok', source: MINDMAP });
	});

	it('accepts [*] as a state diagram link end', () => {
		expect(receiveDiagram(JSON.stringify({
			type: 'state',
			direction: 'TB',
			nodes: [{ id: 'n1', label: 'Idle', shape: 'state' }, { id: 'n2', label: '', shape: 'choice' }],
			links: [
				{ from: '[*]', to: 'n1', style: 'transition' },
				{ from: 'n1', to: 'n2', style: 'transition', label: 'check' },
				{ from: 'n2', to: '[*]', style: 'transition' },
			],
		}))).toMatchObject({ status: 'ok', source: STATE });
	});

	it('reads text and JSON that start with a byte order mark', () => {
		expect(receiveDiagram(`\uFEFF${FLOWCHART}`).status).toBe('ok');
		expect(receiveDiagram(`\uFEFF${JSON.stringify(flowchartJson)}`).status).toBe('ok');
	});

	it('says the input is unreadable, not the diagram, when it is not JSON', () => {
		expect(receiveDiagram('  {"type": ')).toMatchObject({ status: 'unreadable', format: 'json' });
	});

	const fields = (value: unknown) => refusal(JSON.stringify(value)).map(({ field }) => field);

	// generateMermaid が投げる物を、どれも欄の名前付きで断る。
	it.each([
		['an unknown type', { ...flowchartJson, type: 'pie' }, ['type']],
		['an unknown shape', { ...flowchartJson, nodes: [{ id: 'n1', label: 'A', shape: 'hexagon' }], links: [] }, ['nodes[0].shape']],
		['an unknown link style', { ...flowchartJson, links: [{ from: 'n1', to: 'n2', style: 'wavy' }] }, ['links[0].style']],
		['two mind map roots', { type: 'mindmap', nodes: [{ id: 'n1', label: 'A', shape: 'default' }, { id: 'n2', label: 'B', shape: 'default' }] }, ['nodes']],
		['an unknown parent', { type: 'mindmap', nodes: [{ id: 'n1', label: 'A', shape: 'default' }, { id: 'n2', label: 'B', shape: 'default', parent: 'n7' }] }, ['nodes[1].parent']],
		['a loop of parents', {
			type: 'mindmap',
			nodes: [
				{ id: 'n1', label: 'A', shape: 'default' },
				{ id: 'n2', label: 'B', shape: 'default', parent: 'n3' },
				{ id: 'n3', label: 'C', shape: 'default', parent: 'n2' },
			],
		}, ['nodes[1].parent', 'nodes[2].parent']],
		['links in a mind map', { type: 'mindmap', nodes: [{ id: 'n1', label: 'A', shape: 'default' }], links: [{ from: 'n1', to: 'n1', style: 'arrow' }] }, ['links']],
	])('refuses %s, which generateMermaid would throw on', (_, value, expected) => {
		expect(fields(value)).toEqual(expected);
	});

	it.each([
		['nodes that are not an array', { ...flowchartJson, nodes: {} }, ['nodes']],
		['links that are not an array', { ...flowchartJson, links: 'n1 --> n2' }, ['links']],
		['no nodes', { ...flowchartJson, nodes: [], links: [] }, ['nodes']],
		['a missing label', { ...flowchartJson, nodes: [{ id: 'n1', shape: 'rectangle' }], links: [] }, ['nodes[0].label']],
		['a label that is not a string', { ...flowchartJson, nodes: [{ id: 'n1', label: 3, shape: 'rectangle' }], links: [] }, ['nodes[0].label']],
		['a missing direction', { ...flowchartJson, direction: undefined }, ['direction']],
		['a direction the GUI does not offer', { ...flowchartJson, direction: 'TD' }, ['direction']],
		['a direction on a sequence diagram', { type: 'sequence', direction: 'LR', nodes: [{ id: 'n1', label: 'A', shape: 'participant' }] }, ['direction']],
		['a parent outside a mind map', { ...flowchartJson, nodes: [{ id: 'n1', label: 'A', shape: 'rectangle', parent: 'n1' }], links: [] }, ['nodes[0].parent']],
		['an id that is not n1, n2, …', { ...flowchartJson, nodes: [{ id: 'A', label: 'A', shape: 'rectangle' }], links: [] }, ['nodes[0].id']],
		['a repeated id', { ...flowchartJson, nodes: [{ id: 'n1', label: 'A', shape: 'rectangle' }, { id: 'n1', label: 'B', shape: 'rectangle' }], links: [] }, ['nodes[1].id']],
		['a line break in a label', { ...flowchartJson, nodes: [{ id: 'n1', label: 'two\nlines', shape: 'rectangle' }], links: [] }, ['nodes[0].label']],
		['a carriage return in a link label', { ...flowchartJson, links: [{ from: 'n1', to: 'n2', style: 'arrow', label: 'a\rb' }] }, ['links[0].label']],
		['a field the GUI does not read', { ...flowchartJson, title: 'x', links: [{ from: 'n1', to: 'n2', style: 'arrow', lable: 'yes' }] }, ['title', 'links[0].lable']],
		['a link to a node that is not there', { ...flowchartJson, links: [{ from: 'n1', to: 'n9', style: 'arrow' }] }, ['links[0].to']],
		['[*] outside a state diagram', { ...flowchartJson, links: [{ from: '[*]', to: 'n1', style: 'arrow' }] }, ['links[0].from']],
		['a link that is not an object', { ...flowchartJson, links: [null] }, ['links[0]']],
	])('refuses %s, and names the field', (_, value, expected) => {
		expect(fields(value)).toEqual(expected);
	});

	it.each([
		['a label on a choice state', {
			type: 'state',
			direction: 'TB',
			nodes: [{ id: 'n1', label: 'Pick', shape: 'choice' }],
			links: [],
		}, 'nodes[0].label', '"nodes[0].label" is "Pick", but the diagram the GUI writes keeps "". Send the value the GUI keeps.'],
		['spaces around a message', {
			type: 'sequence',
			nodes: [{ id: 'n1', label: 'A', shape: 'participant' }],
			links: [{ from: 'n1', to: 'n1', style: 'solid', label: ' hi ' }],
		}, 'links[0].label', '"links[0].label" is " hi ", but the diagram the GUI writes keeps "hi". Send the value the GUI keeps.'],
	])('refuses %s, which the generated Mermaid would drop', (_, value, field, message) => {
		expect(refusal(JSON.stringify(value))).toEqual([{ field, message }]);
	});

	it('accepts mind map topics in any order, and gives them back in the order the GUI writes them', () => {
		const reception = receiveDiagram(JSON.stringify({
			type: 'mindmap',
			nodes: [
				{ id: 'n1', label: 'Root', shape: 'default' },
				{ id: 'n2', label: 'A', shape: 'default', parent: 'n1' },
				{ id: 'n4', label: 'B', shape: 'default', parent: 'n1' },
				{ id: 'n3', label: 'A child', shape: 'default', parent: 'n2' },
			],
		}));
		expect(reception.status === 'ok' && reception.diagram.nodes.map((node) => node.id)).toEqual(['n1', 'n2', 'n3', 'n4']);
	});

	it('names a dropped field by the place it was sent in, even when the GUI writes the mind map in another order', () => {
		expect(refusal(JSON.stringify({
			type: 'mindmap',
			nodes: [
				{ id: 'n1', label: 'Root', shape: 'default' },
				{ id: 'n2', label: 'A', shape: 'default', parent: 'n1' },
				{ id: 'n4', label: 'B', shape: 'default', parent: 'n1' },
				{ id: 'n3', label: ' ', shape: 'default', parent: 'n2' },
			],
		}))).toEqual([{ field: 'nodes[3].label', message: '"nodes[3].label" is " ", but the diagram the GUI writes keeps "". Send the value the GUI keeps.' }]);
	});

	it('names two mind map roots along with a bad shape and an unknown parent in one run', () => {
		expect(fields({
			type: 'mindmap',
			nodes: [{ id: 'n1', label: 'A', shape: 'blob' }, { id: 'n2', label: 'B', shape: 'default' }, { id: 'n3', label: 'C', shape: 'default', parent: 'n9' }],
		})).toEqual(['nodes[0].shape', 'nodes', 'nodes[2].parent']);
	});

	it('names a repeated id in a mind map without following the loop it makes', () => {
		expect(fields({
			type: 'mindmap',
			nodes: [
				{ id: 'n1', label: 'C', shape: 'default', parent: 'n2' },
				{ id: 'n2', label: 'B', shape: 'default', parent: 'n1' },
				{ id: 'n1', label: 'A', shape: 'default' },
			],
		})).toEqual(['nodes[2].id']);
	});

	it('never throws, whatever JSON it is given', () => {
		for (const value of [null, 0, 'x', [], {}, { type: 'flowchart' }, { type: 'mindmap', nodes: [null] }, { type: 'state', direction: 'TB', nodes: [{}], links: [{}] }]) {
			expect(() => receiveDiagram(JSON.stringify(value))).not.toThrow();
			expect(receiveDiagram(JSON.stringify(value)).status).toBe('refused');
		}
	});

	it('gives Mermaid that opens as the same diagram', () => {
		const reception = receiveDiagram(JSON.stringify(flowchartJson));
		if (reception.status !== 'ok') throw new Error(reception.status);
		expect(parseMermaid(reception.source)).toEqual(flowchartJson);
		expect(generateMermaid(flowchartJson)).toBe(reception.source);
	});
});
