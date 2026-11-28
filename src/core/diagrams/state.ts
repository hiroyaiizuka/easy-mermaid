import type { GraphDefinition } from '../diagram';
import { escapeText, quoteLabel } from '../label';
import { DIRECTIONS } from './directions';

export const STATE: GraphDefinition = {
	structure: 'graph',
	id: 'state',
	name: 'State diagram',
	terms: { node: 'state', nodes: 'States', link: 'transition', links: 'Transitions' },
	directions: DIRECTIONS,
	header: (direction) => ['stateDiagram-v2', `direction ${direction}`],
	shapes: [
		// `state "名前" as id` なら名前に空白や記号を入れられる。`" "` だと id が名前として出るので、空は文字参照にする。
		{ id: 'state', name: 'State', line: (node, label) => `state ${label.trim() ? quoteLabel(label) : '"#32;"'} as ${node}` },
		{ id: 'choice', name: 'Choice', line: (node) => `state ${node} <<choice>>` },
	],
	links: [
		{ id: 'transition', name: 'Transition', line: (from, to, label) => `${from} --> ${to}${label.trim() ? ` : ${escapeText(label.trim())}` : ''}` },
	],
	linkEnds: {
		from: [{ id: '[*]', name: 'Start [*]' }],
		to: [{ id: '[*]', name: 'End [*]' }],
	},
};
