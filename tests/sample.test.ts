import { describe, expect, it } from 'vitest';
import { DIAGRAMS, diagramDefinition } from '../src/core/diagrams';
import { generateMermaid } from '../src/core/generate';
import { parseMermaid } from '../src/core/parse';
import { isUntouchedSample, nextNodeNumber, sampleDiagram } from '../src/core/sample';

describe('sampleDiagram', () => {
	it.each(DIAGRAMS.map((d) => [d.id, d] as const))('%s: the sample reads back as a block made by the GUI', (_id, definition) => {
		const diagram = sampleDiagram(definition, 'LR');
		expect(diagram.nodes.length).toBeGreaterThan(0);
		expect(parseMermaid(generateMermaid(diagram))).toEqual(diagram);
	});

	it('writes the samples the owner asked for', () => {
		const source = (id: string) => generateMermaid(sampleDiagram(diagramDefinition(id), 'TB'));
		expect(source('flowchart')).toBe(['flowchart TB', '    n1(["Start"])', '    n2["Do something"]', '    n3(["Done"])', '    n1 --> n2', '    n2 --> n3'].join('\n'));
		expect(source('sequence')).toBe(['sequenceDiagram', '    participant n1 as Alice', '    participant n2 as Bob', '    n1 ->> n2: Request', '    n2 -->> n1: Reply'].join('\n'));
		expect(source('state')).toBe(['stateDiagram-v2', '    direction TB', '    state "Idle" as n1', '    state "Running" as n2', '    [*] --> n1', '    n1 --> n2', '    n2 --> [*]'].join('\n'));
		expect(source('mindmap')).toBe(['mindmap', '    n1(-"Topic"-)', '      n2(-"Idea 1"-)', '        n3(-"Detail"-)', '      n4(-"Idea 2"-)'].join('\n'));
	});

	it('takes the direction it is given, or the first one the type has', () => {
		expect(sampleDiagram(diagramDefinition('flowchart'), 'RL').direction).toBe('RL');
		expect(sampleDiagram(diagramDefinition('state'), 'nope').direction).toBe('TB');
		expect(sampleDiagram(diagramDefinition('sequence'), 'LR').direction).toBe('');
	});

	it('hands out a new sample each time, so editing one leaves the next alone', () => {
		const definition = diagramDefinition('flowchart');
		const first = sampleDiagram(definition, 'TB');
		const [node] = first.nodes;
		if (node) node.label = 'Changed';
		expect(sampleDiagram(definition, 'TB').nodes[0]?.label).toBe('Start');
	});
});

describe('isUntouchedSample', () => {
	it.each(DIAGRAMS.map((d) => [d.id, d] as const))('%s: a fresh sample is untouched, whatever the direction', (_id, definition) => {
		expect(isUntouchedSample(definition, sampleDiagram(definition, 'TB'))).toBe(true);
		expect(isUntouchedSample(definition, sampleDiagram(definition, 'BT'))).toBe(true);
	});

	it('is touched once a label, a shape, a link or a parent changes, or a node comes or goes', () => {
		const flowchart = diagramDefinition('flowchart');
		const mindmap = diagramDefinition('mindmap');
		const touched = [
			(d: ReturnType<typeof sampleDiagram>) => { d.nodes[0]!.label = 'Begin'; },
			(d: ReturnType<typeof sampleDiagram>) => { d.nodes[1]!.shape = 'diamond'; },
			(d: ReturnType<typeof sampleDiagram>) => { d.links[0]!.label = 'go'; },
			(d: ReturnType<typeof sampleDiagram>) => { d.links[1]!.style = 'dotted'; },
			(d: ReturnType<typeof sampleDiagram>) => { d.links.pop(); },
			(d: ReturnType<typeof sampleDiagram>) => { d.nodes.push({ id: 'n4', label: 'Node 4', shape: 'rectangle' }); },
		];
		for (const touch of touched) {
			const diagram = sampleDiagram(flowchart, 'TB');
			touch(diagram);
			expect(isUntouchedSample(flowchart, diagram)).toBe(false);
		}
		const tree = sampleDiagram(mindmap, '');
		tree.nodes[2]!.parent = 'n1';
		expect(isUntouchedSample(mindmap, tree)).toBe(false);
	});

	it('ignores an order of topics that the written tree does not show', () => {
		const mindmap = diagramDefinition('mindmap');
		const tree = sampleDiagram(mindmap, '');
		// The modal moves a topic to the end when its parent is picked again.
		const [detail] = tree.nodes.splice(2, 1);
		if (detail) tree.nodes.push(detail);
		expect(isUntouchedSample(mindmap, tree)).toBe(true);
	});

	it('is touched when cleared', () => {
		const flowchart = diagramDefinition('flowchart');
		expect(isUntouchedSample(flowchart, { type: 'flowchart', direction: 'TB', nodes: [], links: [] })).toBe(false);
	});

	it('is untouched again once a change is undone by hand', () => {
		const flowchart = diagramDefinition('flowchart');
		const diagram = sampleDiagram(flowchart, 'TB');
		diagram.nodes[0]!.label = 'Begin';
		diagram.nodes[0]!.label = 'Start';
		expect(isUntouchedSample(flowchart, diagram)).toBe(true);
	});
});

describe('nextNodeNumber', () => {
	it('follows the highest number in use', () => {
		expect(nextNodeNumber([])).toBe(1);
		expect(nextNodeNumber([{ id: 'n1', label: '', shape: 'x' }, { id: 'n4', label: '', shape: 'x' }])).toBe(5);
	});
});
