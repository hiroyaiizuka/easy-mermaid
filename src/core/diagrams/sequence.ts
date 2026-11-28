import type { GraphDefinition, LinkStyle, NodeShape } from '../diagram';
import { escapeText, unescapeText } from '../label';
import { END, literal, matcher, NODE_ID } from './pattern';

/** 名前が空のときに書く空白の文字参照。 */
const BLANK = '#32;';

/** 名前とメッセージは trim して書くので、読んだ物も trim する（空白の文字参照だけなら空）。 */
const readText = (text: string) => unescapeText(text).trim();

// Pele は `as` の後の引用符を文字のまま描くので、参加者名も引用符で囲まずに逃がす。
// 空の名前は空白の文字参照にして、id が名前として出ないようにする。
function participant(id: string, name: string, keyword: string): NodeShape {
	const read = matcher(`${literal(keyword)} ${NODE_ID} as (.+)`);
	return {
		id,
		name,
		line: (node, label) => `${keyword} ${node} as ${label.trim() ? escapeText(label.trim()) : BLANK}`,
		parse: (line) => {
			const [node, text] = read(line) ?? [];
			return node === undefined || text === undefined ? null : { id: node, label: readText(text) };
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
			return from === undefined || to === undefined ? null : { from, to, label: readText(text ?? '') };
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
};
