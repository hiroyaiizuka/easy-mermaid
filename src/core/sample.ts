import { type Diagram, type DiagramDefinition, type DiagramNode, pickDirection } from './diagram';
import { generateMermaid } from './generate';

/** モーダルを新しく開いたとき・種類を替えたときの図。向きは引き継いだ向き（選べなければ最初の向き）。 */
export function sampleDiagram(definition: DiagramDefinition, direction: string): Diagram {
	return { type: definition.id, direction: pickDirection(definition, direction), ...definition.sample() };
}

/**
 * 今の図が、その種類の見本から変わっていないか。変わっていなければ、消しても失う物は無い。
 * 書かれる Mermaid テキストで比べる（木の並びの順のように、テキストに出ない違いは見ない）。
 * 向きは見ない。向きは種類を替えても引き継ぐので、替えて失われない。
 */
export function isUntouchedSample(definition: DiagramDefinition, diagram: Diagram): boolean {
	return generateMermaid(diagram) === generateMermaid(sampleDiagram(definition, diagram.direction));
}

/** 次に足すノードの番号。今ある id（`n1`…）の続きにする。 */
export function nextNodeNumber(nodes: readonly DiagramNode[]): number {
	const numbers = nodes.map((node) => Number(/^n(\d+)$/.exec(node.id)?.[1] ?? 0));
	return Math.max(0, ...numbers) + 1;
}
