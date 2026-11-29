import { describe, expect, it } from 'vitest';
import { addNode, EMPTY_CANVAS, freeCanvasName, makeNode, MAX_CANVAS_NAME_BYTES, newNodeId, NODE_GAP, NODE_SIZE, nextPosition, parseCanvas, rectsOf, serializeCanvas } from '../src/core/canvas-json';

const node = (id: string, x: number, y: number, width = 100, height = 50) => ({ id, type: 'text', text: id, x, y, width, height });

/** 決まった並びを返す乱数。 */
const sequence = (...values: number[]) => {
	let i = 0;
	return () => values[i++ % values.length] ?? 0;
};

describe('parseCanvas', () => {
	it('reads nodes, edges, and keys it does not know', () => {
		const text = JSON.stringify({ nodes: [node('a', 0, 0)], edges: [{ id: 'e', fromNode: 'a', toNode: 'a' }], extra: { kept: true } });
		const parsed = parseCanvas(text);
		expect(parsed).toEqual({ ok: true, canvas: JSON.parse(text) as unknown });
	});

	it('reads an empty file and a file without nodes as an empty canvas', () => {
		expect(parseCanvas('')).toEqual({ ok: true, canvas: { nodes: [] } });
		expect(parseCanvas('  \n')).toEqual({ ok: true, canvas: { nodes: [] } });
		expect(parseCanvas('{}')).toEqual({ ok: true, canvas: { nodes: [] } });
		expect(parseCanvas(EMPTY_CANVAS)).toEqual({ ok: true, canvas: { nodes: [], edges: [] } });
	});

	it('refuses broken JSON and JSON that is not an object', () => {
		expect(parseCanvas('{"nodes": [')).toEqual({ ok: false, reason: 'is not valid JSON' });
		expect(parseCanvas('[]')).toEqual({ ok: false, reason: 'is not a JSON object' });
		expect(parseCanvas('null')).toEqual({ ok: false, reason: 'is not a JSON object' });
	});

	it('refuses nodes or edges that are not lists', () => {
		expect(parseCanvas('{"nodes": {}}')).toEqual({ ok: false, reason: 'has "nodes" that is not a list' });
		expect(parseCanvas('{"nodes": [], "edges": "x"}')).toEqual({ ok: false, reason: 'has "edges" that is not a list' });
	});

	it('refuses a node that lacks a required key', () => {
		const full = node('a', 0, 0);
		for (const key of ['id', 'type', 'x', 'y', 'width', 'height'] as const) {
			const broken: Record<string, unknown> = { ...full };
			delete broken[key];
			expect(parseCanvas(JSON.stringify({ nodes: [broken] })).ok, `without ${key}`).toBe(false);
		}
		expect(parseCanvas(JSON.stringify({ nodes: [{ ...full, x: '0' }] })).ok, 'a position written as text').toBe(false);
		expect(parseCanvas(JSON.stringify({ nodes: [{ ...full, id: '' }] })).ok, 'an empty id').toBe(false);
		expect(parseCanvas(JSON.stringify({ nodes: [null] })).ok, 'a node that is not an object').toBe(false);
	});
});

describe('nextPosition', () => {
	it('starts at the origin on an empty canvas', () => {
		expect(nextPosition([])).toEqual({ x: 0, y: 0 });
	});

	it('goes to the right of a single node, top edges aligned', () => {
		expect(nextPosition([node('a', 10, 20, 300, 100)])).toEqual({ x: 10 + 300 + NODE_GAP, y: 20 });
	});

	it('goes to the right of the box around all nodes, at its top', () => {
		const nodes = [node('a', 0, 100, 100, 100), node('b', -500, -40, 900, 50), node('c', 200, 300, 50, 50)];
		expect(nextPosition(nodes)).toEqual({ x: 400 + NODE_GAP, y: -40 });
	});
});

describe('rectsOf', () => {
	it('keeps only entries with a numeric position and size', () => {
		const good = node('a', 0, 0);
		expect(rectsOf([good, { id: 'b' }, null, { ...good, width: Number.NaN }])).toEqual([good]);
	});
});

describe('newNodeId', () => {
	it('is 16 lowercase hex digits', () => {
		expect(newNodeId(new Set())).toMatch(/^[0-9a-f]{16}$/);
		expect(newNodeId(new Set(), sequence(0.99))).toBe('ffffffffffffffff');
	});

	it('avoids ids already in the canvas', () => {
		const taken = new Set(['0000000000000000']);
		expect(newNodeId(taken, sequence(...Array<number>(16).fill(0), ...Array<number>(16).fill(0.5)))).toBe('8888888888888888');
	});
});

describe('makeNode', () => {
	it('makes a file node that points at the part note', () => {
		expect(makeNode({ kind: 'file', file: 'Mermaid/Login.md' }, { x: 1, y: 2 }, 'abc')).toEqual({
			id: 'abc', type: 'file', file: 'Mermaid/Login.md', x: 1, y: 2, ...NODE_SIZE,
		});
	});

	it('makes a text node that holds a copy of the block', () => {
		const text = '```mermaid\nflowchart LR\n  A --> B\n```\n';
		expect(makeNode({ kind: 'text', text }, { x: 0, y: 0 }, 'abc')).toEqual({ id: 'abc', type: 'text', text, x: 0, y: 0, ...NODE_SIZE });
	});
});

describe('addNode', () => {
	it('adds a node to the right and keeps every other node, edge, and key as it was', () => {
		const before = { nodes: [node('a', 0, 0, 100, 50)], edges: [{ id: 'e', fromNode: 'a', toNode: 'a' }], extra: 1 };
		const parsed = parseCanvas(JSON.stringify(before));
		if (!parsed.ok) throw new Error(parsed.reason);
		const { canvas, node: added } = addNode(parsed.canvas, { kind: 'file', file: 'Mermaid/P.md' });
		expect(added).toMatchObject({ type: 'file', file: 'Mermaid/P.md', x: 100 + NODE_GAP, y: 0, ...NODE_SIZE });
		expect(canvas).toEqual({ ...before, nodes: [...before.nodes, added] });
		expect(JSON.parse(serializeCanvas(canvas))).toEqual(canvas);
		expect(parsed.canvas.nodes, 'the canvas it read is not changed').toHaveLength(1);
	});

	it('puts the first node of an empty canvas at the origin', () => {
		const { node: added } = addNode({ nodes: [] }, { kind: 'text', text: 'x' });
		expect(added).toMatchObject({ x: 0, y: 0, type: 'text' });
	});
});

describe('freeCanvasName', () => {
	it('uses the note name when no canvas has it', () => {
		expect(freeCanvasName('Host', ['Host.md'])).toBe('Host.canvas');
	});

	it('numbers the name when it is taken, ignoring case', () => {
		expect(freeCanvasName('Host', ['Host.md', 'host.canvas'])).toBe('Host 2.canvas');
		expect(freeCanvasName('Host', ['Host.canvas', 'Host 2.canvas', 'HOST 3.CANVAS'])).toBe('Host 4.canvas');
	});

	it('shortens a long note name at a character boundary so the file name fits', () => {
		const name = freeCanvasName('あ'.repeat(84), []);
		expect(name).toBe(`${'あ'.repeat(66)}.canvas`);
		expect(new TextEncoder().encode(name.replace(/\.canvas$/, '')).length).toBeLessThanOrEqual(MAX_CANVAS_NAME_BYTES);
	});
});
