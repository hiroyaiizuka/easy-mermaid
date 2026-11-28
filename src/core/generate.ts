import type { Diagram, DiagramLink, DiagramNode, LinkStyle, NodeShape } from './diagram';
import { diagramDefinition } from './diagrams';

const INDENT = '    ';

// Mermaid の文字参照（`#数字;`）で、引用符の中でも記法やノートのコードブロックを壊しうる文字を逃がす。
// `#` 自体も逃がすので、利用者が打った `#quot;` は文字のまま出る。
const ENTITIES: Record<string, string> = {
	'"': '#quot;',
	'#': '#35;',
	';': '#59;',
	'%': '#37;',
	'&': '#38;',
	'<': '#60;',
	'>': '#62;',
	'[': '#91;',
	']': '#93;',
	'{': '#123;',
	'}': '#125;',
	'|': '#124;',
	'`': '#96;',
};

export function quoteLabel(label: string): string {
	const escaped = label
		.replace(/["#;%&<>[\]{}|`]/g, (c) => ENTITIES[c] ?? c)
		.replace(/\r?\n/g, '<br>');
	return `"${escaped}"`;
}

export function generateMermaid(diagram: Diagram): string {
	const definition = diagramDefinition(diagram.type);
	const shapes = new Map(definition.shapes.map((s) => [s.id, s]));
	const links = new Map(definition.links.map((l) => [l.id, l]));
	return [
		`${definition.keyword} ${diagram.direction}`,
		...diagram.nodes.map((node) => INDENT + nodeLine(node, lookup(shapes, node.shape, 'node shape'))),
		...diagram.links.map((link) => INDENT + linkLine(link, lookup(links, link.style, 'link style'))),
	].join('\n');
}

export function toCodeBlock(source: string): string {
	return '```mermaid\n' + source + '\n```';
}

function nodeLine(node: DiagramNode, shape: NodeShape): string {
	// 空のラベルは空白 1 つにして、形だけの箱を残す。
	return `${node.id}${shape.open}${quoteLabel(node.label || ' ')}${shape.close}`;
}

function linkLine(link: DiagramLink, style: LinkStyle): string {
	const label = link.label.trim() ? `|${quoteLabel(link.label)}|` : '';
	return `${link.from} ${style.arrow}${label} ${link.to}`;
}

function lookup<T>(table: Map<string, T>, id: string, what: string): T {
	const found = table.get(id);
	if (!found) throw new Error(`Unknown ${what}: ${id}`);
	return found;
}
