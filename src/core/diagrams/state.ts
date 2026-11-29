import type { GraphDefinition } from '../diagram';
import { BLANK, escapeText, quoteLabel, unescapeText, unescapeTrimmed } from '../label';
import { DIRECTIONS } from './directions';
import { END, matcher, NODE_TOKEN, QUOTED } from './pattern';

const readState = matcher(`state ${QUOTED} as ${NODE_TOKEN}`);
const readChoice = matcher(`state ${NODE_TOKEN} <<choice>>`);
const readTransition = matcher(`${END} --> ${END}(?: : (.+))?`);

export const STATE: GraphDefinition = {
	structure: 'graph',
	id: 'state',
	name: 'State diagram',
	terms: { node: 'state', nodes: 'States', link: 'transition', links: 'Transitions' },
	directions: DIRECTIONS,
	header: (direction) => ['stateDiagram-v2', `direction ${direction}`],
	shapes: [
		// `state "名前" as id` なら名前に空白や記号を入れられる。`" "` だと id が名前として出るので、空は文字参照にする。
		{
			id: 'state',
			name: 'State',
			line: (node, label) => `state ${label.trim() ? quoteLabel(label) : `"${BLANK}"`} as ${node}`,
			parse: (line) => {
				const [quoted, node] = readState(line) ?? [];
				if (quoted === undefined || node === undefined) return null;
				return { id: node, label: quoted === BLANK ? '' : unescapeText(quoted) };
			},
		},
		// choice の行はラベルを書かないので、読んだラベルは空。
		{
			id: 'choice',
			name: 'Choice',
			line: (node) => `state ${node} <<choice>>`,
			parse: (line) => {
				const [node] = readChoice(line) ?? [];
				return node === undefined ? null : { id: node, label: '' };
			},
		},
	],
	links: [
		{
			id: 'transition',
			name: 'Transition',
			line: (from, to, label) => `${from} --> ${to}${label.trim() ? ` : ${escapeText(label.trim())}` : ''}`,
			parse: (line) => {
				const [from, to, text] = readTransition(line) ?? [];
				return from === undefined || to === undefined ? null : { from, to, label: unescapeTrimmed(text ?? '') };
			},
		},
	],
	linkEnds: {
		from: [{ id: '[*]', name: 'Start [*]' }],
		to: [{ id: '[*]', name: 'End [*]' }],
	},
	sample: () => ({
		nodes: [
			{ id: 'n1', label: 'Idle', shape: 'state' },
			{ id: 'n2', label: 'Running', shape: 'state' },
		],
		links: [
			{ from: '[*]', to: 'n1', style: 'transition', label: '' },
			{ from: 'n1', to: 'n2', style: 'transition', label: '' },
			{ from: 'n2', to: '[*]', style: 'transition', label: '' },
		],
	}),
};
