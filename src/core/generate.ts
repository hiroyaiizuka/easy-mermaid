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

export function toCodeBlock(source: string): string {
	return '```mermaid\n' + source + '\n```';
}
