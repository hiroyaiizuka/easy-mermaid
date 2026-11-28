import { type Diagram, findById } from './diagram';
import { diagramDefinition } from './diagrams';

const INDENT = '    ';

export function generateMermaid(diagram: Diagram): string {
	const definition = diagramDefinition(diagram.type);
	const [first, ...rest] = definition.header(diagram.direction);
	return [
		first,
		...rest,
		...diagram.nodes.map((node) => findById(definition.shapes, node.shape, 'node shape').line(node.id, node.label)),
		...diagram.links.map((link) => findById(definition.links, link.style, 'link style').line(link.from, link.to, link.label.trim())),
	].map((line, i) => (i === 0 ? line : INDENT + line)).join('\n');
}

export function toCodeBlock(source: string): string {
	return '```mermaid\n' + source + '\n```';
}
