import type { DiagramDefinition } from '../diagram';

export const FLOWCHART: DiagramDefinition = {
	id: 'flowchart',
	name: 'Flowchart',
	keyword: 'flowchart',
	directions: [
		{ id: 'TB', name: 'Top to bottom' },
		{ id: 'LR', name: 'Left to right' },
		{ id: 'BT', name: 'Bottom to top' },
		{ id: 'RL', name: 'Right to left' },
	],
	shapes: [
		{ id: 'rectangle', name: 'Rectangle', open: '[', close: ']' },
		{ id: 'rounded', name: 'Rounded', open: '(', close: ')' },
		{ id: 'diamond', name: 'Diamond', open: '{', close: '}' },
		{ id: 'circle', name: 'Circle', open: '((', close: '))' },
		{ id: 'stadium', name: 'Stadium', open: '([', close: '])' },
	],
	links: [
		{ id: 'arrow', name: 'Arrow', arrow: '-->' },
		{ id: 'dotted', name: 'Dotted arrow', arrow: '-.->' },
		{ id: 'thick', name: 'Thick arrow', arrow: '==>' },
		{ id: 'line', name: 'Line', arrow: '---' },
	],
};
