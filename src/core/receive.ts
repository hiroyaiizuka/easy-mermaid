import { type Diagram, type DiagramDefinition, type DiagramLink, type DiagramNode, treeOrder } from './diagram';
import { DIAGRAMS } from './diagrams';
import { generateMermaid } from './generate';
import { isObject } from './json';
import { ID_RULE, isNodeId, LINE_BREAK_RULE, type Problem, readMermaid } from './parse';

/**
 * AI などが出した図を受ける口（エージェント向けの check-part と、後でプラグインのコマンドが使う）。
 * - `ok`：GUI で開ける。`source` は部品ノートに書く Mermaid テキスト（JSON なら生成した物）。
 * - `refused`：GUI で開けない。どの行（Mermaid）かどの欄（JSON）が合わないか。
 * - `unreadable`：JSON として読めない（図の誤りではなく、渡し方の誤り）。
 */
export type Reception
	= | { status: 'ok'; format: Format; diagram: Diagram; source: string }
		| { status: 'refused'; format: Format; problems: Problem[] }
		| { status: 'unreadable'; format: 'json'; message: string };

export type Format = 'mermaid' | 'json';

/** Mermaid テキストか Diagram JSON（先頭の空白の後が `{` なら JSON）を受ける。投げない。 */
export function receiveDiagram(received: string): Reception {
	// 先頭の BOM（Windows のエディタが付ける）は、文字として読まない。
	const input = received.replace(/^\uFEFF/, '');
	if (input.trimStart().startsWith('{')) return receiveJson(input);
	const reading = readMermaid(input);
	return reading.ok
		? { status: 'ok', format: 'mermaid', diagram: reading.diagram, source: reading.source }
		: { status: 'refused', format: 'mermaid', problems: reading.problems };
}

function receiveJson(input: string): Reception {
	let value: unknown;
	try {
		value = JSON.parse(input);
	} catch (error) {
		return { status: 'unreadable', format: 'json', message: `The input starts with "{" but is not valid JSON: ${error instanceof Error ? error.message : String(error)}` };
	}
	const checked = checkJson(value);
	if (!checked.ok) return { status: 'refused', format: 'json', problems: checked.problems };
	const source = generateMermaid(checked.diagram);
	const reading = readMermaid(source);
	if (!reading.ok) {
		// 欄ごとの確かめを通った物は読めるはず。読めなければ、生成した行を添えて断る。
		return { status: 'refused', format: 'json', problems: reading.problems.map(({ message, expected }) => ({ field: '', message: `The Mermaid made from this JSON is not one the GUI opens. ${message}`, ...(expected ? { expected } : {}) })) };
	}
	const dropped = droppedFields(checked.diagram, reading.diagram, checked.order);
	return dropped.length > 0
		? { status: 'refused', format: 'json', problems: dropped }
		: { status: 'ok', format: 'json', diagram: reading.diagram, source };
}

type Checked = { ok: true; diagram: Diagram; order: number[] } | { ok: false; problems: Problem[] };

/** generateMermaid に渡す前に、形を全部確かめる（生成が投げる物も、黙って捨てる物も、理由にする）。 */
function checkJson(value: unknown): Checked {
	const problems: Problem[] = [];
	const fail = (field: string, message: string) => problems.push({ field, message: `${field ? `"${field}"` : 'The JSON'} ${message}` });
	if (!isObject(value)) {
		fail('', 'must be an object with "type", "direction", "nodes", and "links".');
		return { ok: false, problems };
	}
	unknownKeys(value, ['type', 'direction', 'nodes', 'links'], '', fail);
	const definition = DIAGRAMS.find((d) => d.id === value.type);
	if (!definition) {
		fail('type', `must be one of ${quoted(DIAGRAMS.map((d) => d.id))}.`);
		return { ok: false, problems };
	}
	const direction = checkDirection(definition, value.direction, fail);
	const nodes = checkNodes(definition, value.nodes, fail);
	const links = checkLinks(definition, value.links, nodes, fail);
	// 親をたどる（輪と並び）のは、ほかの欄が通ってから（重なった id では、たどる道が 1 つに決まらない）。
	const order = nodes && definition.structure === 'tree' ? checkTree(nodes, fail, { followParents: problems.length === 0 }) : nodes?.map((_, i) => i);
	if (problems.length > 0 || direction === null || !nodes || !links || !order) return { ok: false, problems };
	return { ok: true, diagram: { type: definition.id, direction, nodes, links }, order };
}

type Fail = (field: string, message: string) => void;

function checkDirection(definition: DiagramDefinition, value: unknown, fail: Fail): string | null {
	if (!definition.directions) {
		if (value === undefined || value === '') return '';
		fail('direction', `must be "" or left out. A ${definition.name.toLowerCase()} has no direction.`);
		return null;
	}
	const ids = definition.directions.map((d) => d.id);
	if (typeof value === 'string' && ids.includes(value)) return value;
	fail('direction', `must be one of ${quoted(ids)}.`);
	return null;
}

function checkNodes(definition: DiagramDefinition, value: unknown, fail: Fail): DiagramNode[] | null {
	if (!Array.isArray(value)) {
		fail('nodes', 'must be an array.');
		return null;
	}
	if (value.length === 0) fail('nodes', `must have at least one ${definition.terms.node}.`);
	const shapes = definition.shapes.map((shape) => shape.id);
	const seen = new Set<string>();
	const nodes: DiagramNode[] = [];
	for (const [i, node] of value.entries()) {
		const field = `nodes[${i}]`;
		if (!isObject(node)) {
			fail(field, 'must be an object with "id", "label", and "shape".');
			continue;
		}
		unknownKeys(node, ['id', 'label', 'shape', 'parent'], field, fail);
		const id = text(node, 'id', field, fail);
		const label = text(node, 'label', field, fail);
		const shape = text(node, 'shape', field, fail);
		if (id !== null) {
			if (!isNodeId(id)) fail(`${field}.id`, `is "${id}". ${ID_RULE}`);
			else if (seen.has(id)) fail(`${field}.id`, `repeats the id ${id}. Each ${definition.terms.node} needs its own id.`);
			seen.add(id);
		}
		if (label !== null && hasLineBreak(label)) fail(`${field}.label`, `has a line break. ${LINE_BREAK_RULE}`);
		if (shape !== null && !shapes.includes(shape)) fail(`${field}.shape`, `must be one of ${quoted(shapes)}.`);
		const parent = node.parent ?? undefined;
		if (parent !== undefined && definition.structure !== 'tree') fail(`${field}.parent`, `is only for a mind map. A ${definition.name.toLowerCase()} uses links.`);
		if (parent !== undefined && typeof parent !== 'string') fail(`${field}.parent`, 'must be the id of another node, or null for the root.');
		if (id === null || label === null || shape === null) continue;
		nodes.push({ id, label, shape, ...(typeof parent === 'string' && definition.structure === 'tree' ? { parent } : {}) });
	}
	return nodes.length === value.length ? nodes : null;
}

function checkLinks(definition: DiagramDefinition, value: unknown, nodes: DiagramNode[] | null, fail: Fail): DiagramLink[] | null {
	if (value === undefined) return [];
	if (!Array.isArray(value)) {
		fail('links', 'must be an array.');
		return null;
	}
	if (definition.structure === 'tree') {
		if (value.length === 0) return [];
		fail('links', 'must be empty. A mind map gives each topic a "parent" instead of links.');
		return null;
	}
	const styles = definition.links.map((style) => style.id);
	const ids = new Set(nodes?.map((node) => node.id));
	const links: DiagramLink[] = [];
	for (const [i, link] of value.entries()) {
		const field = `links[${i}]`;
		if (!isObject(link)) {
			fail(field, 'must be an object with "from", "to", and "style".');
			continue;
		}
		unknownKeys(link, ['from', 'to', 'style', 'label'], field, fail);
		const from = text(link, 'from', field, fail);
		const to = text(link, 'to', field, fail);
		const style = text(link, 'style', field, fail);
		const label = link.label === undefined ? '' : text(link, 'label', field, fail);
		for (const [side, id] of [['from', from], ['to', to]] as const) {
			const ends = definition.linkEnds?.[side].map((end) => end.id) ?? [];
			// ノードの欄が誤っていれば、そちらの理由だけを返す（つながる先を正しく見られない）。
			if (id === null || !nodes || ids.has(id) || ends.includes(id)) continue;
			fail(`${field}.${side}`, `is "${id}", which is not a node id${ends.length > 0 ? ` or ${quoted(ends)}` : ''}.`);
		}
		if (style !== null && !styles.includes(style)) fail(`${field}.style`, `must be one of ${quoted(styles)}.`);
		if (label !== null && hasLineBreak(label)) fail(`${field}.label`, `has a line break. ${LINE_BREAK_RULE}`);
		if (from === null || to === null || style === null || label === null) continue;
		links.push({ from, to, style, label });
	}
	return links.length === value.length ? links : null;
}

/** 根が 1 つ・親がある・輪が無いを確かめ、生成と同じ並び（根から深さ優先）の、受けた nodes の添え字を返す。 */
function checkTree(nodes: readonly DiagramNode[], fail: Fail, { followParents }: { followParents: boolean }): number[] | null {
	const roots = nodes.flatMap((node, i) => (node.parent === undefined ? [i] : []));
	const oneRoot = nodes.length === 0 || roots.length === 1;
	if (!oneRoot) fail('nodes', `must have exactly one root (a node with no "parent"), but has ${roots.length}.`);
	const ids = new Set(nodes.map((node) => node.id));
	const unknown = nodes.flatMap((node, i) => (node.parent !== undefined && !ids.has(node.parent) ? [i] : []));
	for (const i of unknown) fail(`nodes[${i}].parent`, `is "${nodes[i]?.parent}", which is not a node id.`);
	if (!oneRoot || unknown.length > 0 || !followParents) return null;
	const reachesRoot = isReachable(nodes);
	const lost = nodes.flatMap((node, i) => (reachesRoot(node) ? [] : [i]));
	for (const i of lost) fail(`nodes[${i}].parent`, 'is part of a loop of parents, so this node is not under the root.');
	if (lost.length > 0) return null;
	return treeOrder(nodes).map(({ node }) => nodes.indexOf(node));
}

/** 親をたどって根に着くか（輪の中の物は着かない）。 */
function isReachable(nodes: readonly DiagramNode[]): (node: DiagramNode) => boolean {
	const byId = new Map(nodes.map((node) => [node.id, node]));
	return (node) => {
		const visited = new Set<DiagramNode>();
		let current: DiagramNode | undefined = node;
		while (current && !visited.has(current)) {
			if (current.parent === undefined) return true;
			visited.add(current);
			current = byId.get(current.parent);
		}
		return false;
	};
}

/** 生成で黙って変わる欄（状態遷移図の choice のラベル、前後の空白など）。木は生成の並びにそろえて比べる。 */
function droppedFields(sent: Diagram, read: Diagram, order: readonly number[]): Problem[] {
	const problems: Problem[] = [];
	for (const key of ['nodes', 'links'] as const) {
		if (sent[key].length !== read[key].length) {
			problems.push({ field: key, message: `"${key}" has ${sent[key].length} items, but the diagram the GUI writes keeps ${read[key].length}.` });
		}
	}
	if (problems.length > 0) return problems;
	order.forEach((index, position) => {
		const before = sent.nodes[index];
		const after = read.nodes[position];
		if (!before || !after) return;
		for (const key of ['id', 'label', 'shape', 'parent'] as const) {
			if (before[key] !== after[key]) problems.push(changed(`nodes[${index}].${key}`, before[key], after[key]));
		}
	});
	sent.links.forEach((before, i) => {
		const after = read.links[i];
		if (!after) return;
		for (const key of ['from', 'to', 'style', 'label'] as const) {
			if (before[key] !== after[key]) problems.push(changed(`links[${i}].${key}`, before[key], after[key]));
		}
	});
	return problems;
}

function changed(field: string, before: string | undefined, after: string | undefined): Problem {
	return { field, message: `"${field}" is ${JSON.stringify(before ?? null)}, but the diagram the GUI writes keeps ${JSON.stringify(after ?? null)}. Send the value the GUI keeps.` };
}

/** 知らない欄は、生成で黙って消える（綴りを誤った `lable` など）。 */
function unknownKeys(record: Record<string, unknown>, known: readonly string[], field: string, fail: Fail): void {
	for (const key of Object.keys(record)) {
		if (!known.includes(key)) fail(field ? `${field}.${key}` : key, `is not a field the GUI reads, so it would be lost. Use only ${quoted(known)}.`);
	}
}

/** 部品ノートを読む側は `\r` も改行と読む。 */
function hasLineBreak(label: string): boolean {
	return /[\r\n]/.test(label);
}

function text(record: Record<string, unknown>, key: string, field: string, fail: Fail): string | null {
	const value = record[key];
	if (typeof value === 'string') return value;
	fail(`${field}.${key}`, value === undefined ? 'is missing.' : 'must be a string.');
	return null;
}

function quoted(ids: readonly string[]): string {
	return ids.map((id) => `"${id}"`).join(', ');
}
