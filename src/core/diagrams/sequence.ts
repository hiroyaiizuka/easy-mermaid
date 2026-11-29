import type { GraphDefinition, LinkStyle, NodeShape } from '../diagram';
import { BLANK, escapeText, unescapeTrimmed } from '../label';
import { END, literal, matcher, NODE_TOKEN } from './pattern';

// Pele は `as` の後の引用符を文字のまま描くので、参加者名も引用符で囲まずに逃がす。
// 空の名前は空白の文字参照にして、id が名前として出ないようにする。
function participant(id: string, name: string, keyword: string): NodeShape {
	const read = matcher(`${literal(keyword)} ${NODE_TOKEN} as (.+)`);
	return {
		id,
		name,
		line: (node, label) => `${keyword} ${node} as ${label.trim() ? escapeText(label.trim()) : BLANK}`,
		parse: (line) => {
			const [node, text] = read(line) ?? [];
			return node === undefined || text === undefined ? null : { id: node, label: unescapeTrimmed(text) };
		},
	};
}

// メッセージには `:` が要るので、ラベルが無くても `:` は残す（行末に空白は残さない）。
function message(id: string, name: string, arrow: string): LinkStyle {
	const read = matcher(`${END} ${literal(arrow)} ${END}:(?: (.+))?`);
	return {
		id,
		name,
		line: (from, to, label) => `${from} ${arrow} ${to}:${label.trim() ? ` ${escapeText(label.trim())}` : ''}`,
		parse: (line) => {
			const [from, to, text] = read(line) ?? [];
			return from === undefined || to === undefined ? null : { from, to, label: unescapeTrimmed(text ?? '') };
		},
	};
}

export const SEQUENCE: GraphDefinition = {
	structure: 'graph',
	id: 'sequence',
	name: 'Sequence diagram',
	terms: { node: 'participant', nodes: 'Participants', link: 'message', links: 'Messages' },
	header: () => ['sequenceDiagram'],
	shapes: [
		participant('participant', 'Box', 'participant'),
		participant('actor', 'Stick figure', 'actor'),
	],
	links: [
		message('solid', 'Arrow', '->>'),
		message('dotted', 'Dotted arrow', '-->>'),
		message('solidLine', 'Line', '->'),
		message('dottedLine', 'Dotted line', '-->'),
		message('cross', 'Cross', '-x'),
		message('async', 'Open arrow (async)', '-)'),
	],
	sample: () => ({
		nodes: [
			{ id: 'n1', label: 'Alice', shape: 'participant' },
			{ id: 'n2', label: 'Bob', shape: 'participant' },
		],
		links: [
			{ from: 'n1', to: 'n2', style: 'solid', label: 'Request' },
			{ from: 'n2', to: 'n1', style: 'dotted', label: 'Reply' },
		],
	}),
};
