import { type Diagram, type DiagramDefinition, type DiagramNode, findById, treeOrder } from './diagram';
import { diagramDefinition } from './diagrams';

export const INDENT = '    ';
export const TREE_INDENT = '  ';

export function generateMermaid(diagram: Diagram): string {
	const definition = diagramDefinition(diagram.type);
	return [
		...definition.header(diagram.direction),
		...bodyLines(definition, diagram),
	].map((line, i) => (i === 0 ? line : INDENT + line)).join('\n');
}

function bodyLines(definition: DiagramDefinition, diagram: Diagram): string[] {
	const nodeLine = (node: DiagramNode) => findById(definition.shapes, node.shape, 'node shape').line(node.id, node.label);
	if (definition.structure === 'tree') {
		if (diagram.links.length > 0) throw new Error('A tree has no links');
		// 親子は字下げの深さだけで決まる。
		return treeOrder(diagram.nodes).map(({ node, depth }) => TREE_INDENT.repeat(depth) + nodeLine(node));
	}
	return [
		...diagram.nodes.map(nodeLine),
		...diagram.links.map((link) => findById(definition.links, link.style, 'link style').line(link.from, link.to, link.label)),
	];
}

/** ```mermaid ブロック（フェンス込み。末尾に改行なし）。フェンスは、中身の行頭のどのバッククォートの並びより長くする（中身でブロックが閉じないように）。 */
export function toCodeBlock(source: string): string {
	const fence = fenceFor(source);
	return `${fence}mermaid\n${source}\n${fence}`;
}

/** 中身の行頭のどのバッククォートの並びより長いフェンス（3 つ以上）。 */
export function fenceFor(source: string): string {
	const longest = Math.max(0, ...source.split('\n').map((line) => line.match(/^\s*(`+)/)?.[1]?.length ?? 0));
	return '`'.repeat(Math.max(3, longest + 1));
}
