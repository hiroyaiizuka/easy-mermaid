import type { GraphDefinition } from '../diagram';
import { escapeText, quoteLabel, unescapeText, unquoteLabel } from '../label';
import { DIRECTIONS } from './directions';
import { END, matcher, NODE_ID, QUOTED } from './pattern';

/** 名前が空のときに書く物。`" "` だと id が名前として出るので、空白の文字参照にする。 */
const BLANK = '"#32;"';

const readState = matcher(`state ${QUOTED} as ${NODE_ID}`);
const readChoice = matcher(`state ${NODE_ID} <<choice>>`);
const readTransition = matcher(`${END} --> ${END}(?: : (.+))?`);

export const STATE: GraphDefinition = {
	structure: 'graph',
	id: 'state',
	name: 'State diagram',
	terms: { node: 'state', nodes: 'States', link: 'transition', links: 'Transitions' },
	directions: DIRECTIONS,
	header: (direction) => ['stateDiagram-v2', `direction ${direction}`],
	shapes: [
		// `state "名前" as id` なら名前に空白や記号を入れられる。
		{
			id: 'state',
			name: 'State',
			line: (node, label) => `state ${label.trim() ? quoteLabel(label) : BLANK} as ${node}`,
			parse: (line) => {
				const [quoted, node] = readState(line) ?? [];
				const label = quoted === BLANK ? '' : quoted === undefined ? null : unquoteLabel(quoted);
				return node === undefined || label === null ? null : { id: node, label };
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
				return from === undefined || to === undefined ? null : { from, to, label: unescapeText(text ?? '').trim() };
			},
		},
	],
	linkEnds: {
		from: [{ id: '[*]', name: 'Start [*]' }],
		to: [{ id: '[*]', name: 'End [*]' }],
	},
};
