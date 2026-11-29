import { type Diagram, type DiagramDefinition, type DiagramLink, type DiagramNode, pickDirection } from './diagram';

/** モーダルを新しく開いたとき・見本のまま種類を替えたときの図。向きは引き継いだ向き（選べなければ最初の向き）。 */
export function sampleDiagram(definition: DiagramDefinition, direction: string): Diagram {
	return { type: definition.id, direction: pickDirection(definition, direction), ...definition.sample() };
}

/**
 * 中身（ノードと辺）が、その種類の見本から変わっていないか。変わっていなければ、種類を替えても失う物は無い。
 * 向きは見ない。向きは種類を替えても引き継ぐので、替えて失われない。
 */
export function isUntouchedSample(definition: DiagramDefinition, diagram: Diagram): boolean {
	const sample = definition.sample();
	return sameItems(diagram.nodes, sample.nodes, sameNode) && sameItems(diagram.links, sample.links, sameLink);
}

/** 次に足すノードの番号。今ある id（`n1`…）の続きにする。 */
export function nextNodeNumber(nodes: readonly DiagramNode[]): number {
	const numbers = nodes.map((node) => Number(/^n(\d+)$/.exec(node.id)?.[1] ?? 0));
	return Math.max(0, ...numbers) + 1;
}

function sameItems<T>(a: readonly T[], b: readonly T[], same: (x: T, y: T) => boolean): boolean {
	return a.length === b.length && a.every((item, i) => same(item, b[i] as T));
}

function sameNode(a: DiagramNode, b: DiagramNode): boolean {
	return a.id === b.id && a.label === b.label && a.shape === b.shape && a.parent === b.parent;
}

function sameLink(a: DiagramLink, b: DiagramLink): boolean {
	return a.from === b.from && a.to === b.to && a.style === b.style && a.label === b.label;
}
