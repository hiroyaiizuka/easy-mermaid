import type { GraphDefinition, LinkStyle, NodeShape } from '../diagram';
import { quoteLabel } from '../label';
import { DIRECTIONS } from './directions';

function shape(id: string, name: string, open: string, close: string): NodeShape {
	// 空のラベルは空白 1 つにして、形だけの箱を残す。
	return { id, name, line: (node, label) => `${node}${open}${quoteLabel(label || ' ')}${close}` };
}

function link(id: string, name: string, arrow: string): LinkStyle {
	return { id, name, line: (from, to, label) => `${from} ${arrow}${label.trim() ? `|${quoteLabel(label)}|` : ''} ${to}` };
}

export const FLOWCHART: GraphDefinition = {
	structure: 'graph',
	id: 'flowchart',
	name: 'Flowchart',
	terms: { node: 'node', nodes: 'Nodes', link: 'link', links: 'Links' },
	directions: DIRECTIONS,
	header: (direction) => [`flowchart ${direction}`],
	shapes: [
		shape('rectangle', 'Rectangle', '[', ']'),
		shape('rounded', 'Rounded', '(', ')'),
		shape('diamond', 'Diamond', '{', '}'),
		shape('circle', 'Circle', '((', '))'),
		shape('stadium', 'Stadium', '([', '])'),
	],
	links: [
		link('arrow', 'Arrow', '-->'),
		link('dotted', 'Dotted arrow', '-.->'),
		link('thick', 'Thick arrow', '==>'),
		link('line', 'Line', '---'),
	],
};
