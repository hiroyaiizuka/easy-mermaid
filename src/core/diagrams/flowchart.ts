import type { GraphDefinition, LinkStyle } from '../diagram';
import { quoteLabel, unescapeText } from '../label';
import { DIRECTIONS } from './directions';
import { END, literal, matcher, QUOTED, quotedShape } from './pattern';

function link(id: string, name: string, arrow: string): LinkStyle {
	const read = matcher(`${END} ${literal(arrow)}(?:\\|${QUOTED}\\|)? ${END}`);
	return {
		id,
		name,
		line: (from, to, label) => `${from} ${arrow}${label.trim() ? `|${quoteLabel(label)}|` : ''} ${to}`,
		parse: (line) => {
			const [from, quoted, to] = read(line) ?? [];
			return from === undefined || to === undefined ? null : { from, to, label: unescapeText(quoted ?? '') };
		},
	};
}

export const FLOWCHART: GraphDefinition = {
	structure: 'graph',
	id: 'flowchart',
	name: 'Flowchart',
	terms: { node: 'node', nodes: 'Nodes', link: 'link', links: 'Links' },
	directions: DIRECTIONS,
	header: (direction) => [`flowchart ${direction}`],
	shapes: [
		quotedShape('rectangle', 'Rectangle', '[', ']'),
		quotedShape('rounded', 'Rounded', '(', ')'),
		quotedShape('diamond', 'Diamond', '{', '}'),
		quotedShape('circle', 'Circle', '((', '))'),
		quotedShape('stadium', 'Stadium', '([', '])'),
	],
	links: [
		link('arrow', 'Arrow', '-->'),
		link('dotted', 'Dotted arrow', '-.->'),
		link('thick', 'Thick arrow', '==>'),
		link('line', 'Line', '---'),
	],
	sample: () => ({
		nodes: [
			{ id: 'n1', label: 'Start', shape: 'stadium' },
			{ id: 'n2', label: 'Do something', shape: 'rectangle' },
			{ id: 'n3', label: 'Done', shape: 'stadium' },
		],
		links: [
			{ from: 'n1', to: 'n2', style: 'arrow', label: '' },
			{ from: 'n2', to: 'n3', style: 'arrow', label: '' },
		],
	}),
};
