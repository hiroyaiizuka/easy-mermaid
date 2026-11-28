import type { GraphDefinition, LinkStyle } from '../diagram';
import { quoteLabel, unquoteLabel } from '../label';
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
			const label = quoted === undefined ? '' : unquoteLabel(quoted);
			return from === undefined || to === undefined || label === null ? null : { from, to, label };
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
};
