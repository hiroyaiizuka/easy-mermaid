import type { Choice, Diagram, DiagramDefinition, NodeShape } from './diagram';
import { generateMermaid, INDENT, TREE_INDENT } from './generate';
import { COLON_ESCAPE, LABEL_ESCAPES } from './label';
import { sampleDiagram } from './sample';

/** 依頼文の最後の行。利用者がこの後に、欲しい図を書く。 */
export const PROMPT_REQUEST = 'Describe the diagram you want: ';

/**
 * 「Copy AI prompt」が clipboard に置く、AI への依頼文（英語）。
 * 説明書（skills/easy-mermaid/SKILL.md）と同じ事実から作るため、文を写さずに図の種類の定義から組む。
 */
export function aiPrompt(definition: DiagramDefinition, direction: string): string {
	const sample = sampleDiagram(definition, direction);
	const { terms } = definition;
	const graph = definition.structure === 'graph' ? definition : null;
	const [first, ...rest] = definition.header(sample.direction);
	// 引用符で囲まない形（シーケンス図の名前とメッセージ、状態遷移図の遷移のラベル）があれば、`:` も逃がす。
	const forms = [...definition.shapes.map((shape) => shape.line('n1', 'Label')), ...(graph?.links ?? []).map((style) => style.line('n1', 'n2', 'Label'))];
	const quotesEveryLabel = forms.every((line) => line.includes('"Label"'));
	// ラベルを書かない形（状態遷移図の choice）。JSON でもラベルは空で送る（受け口は、生成で消えるラベルを断る）。
	const unlabeled = definition.shapes.filter((shape) => !keepsLabel(shape));
	const nodeOrder = graph
		? `Write the first line${rest.length > 0 ? 's' : ''}, then every ${terms.node} line, then every ${graph.terms.link} line. Do not mix ${terms.nodes.toLowerCase()} and ${graph.terms.links.toLowerCase()}.`
		: `After the first line comes one root ${terms.node}. Each level down adds ${TREE_INDENT.length} more spaces. Write the tree depth first: a ${terms.node}, then all of its children, then its next sibling. There are no links.`;

	const lines = [
		`Draw a ${definition.name.toLowerCase()} for Easy Mermaid, an Obsidian plugin. Its GUI opens a diagram only when the Mermaid is written exactly the way the GUI writes it, so follow these rules.`,
		'',
		'## Mermaid the GUI writes',
		'',
		rest.length === 0 ? `- The first line is \`${first}\`.` : `- The first lines are \`${first}\`, then ${rest.map((line) => `\`${INDENT}${line}\``).join(', then ')}.`,
		...(definition.directions ? [`- The direction can be ${orList(definition.directions.map((d) => `\`${d.id}\``))} (${definition.directions.map((d) => `${d.id}: ${d.name.toLowerCase()}`).join(', ')}).`] : []),
		`- Every line after the first starts with ${INDENT.length} spaces.`,
		`- ${nodeOrder}`,
		`- ${capitalize(terms.node)} ids are \`n1\`, \`n2\`, \`n3\`, … in order. Use no other ids.`,
		'- A label is one line. Do not write `<br>`.',
		`- Escape these characters in labels: ${LABEL_ESCAPES.map(([c, entity]) => `${code(c)} → \`${entity}\``).join(', ')}.${quotesEveryLabel ? '' : ` In labels that are not in quotes, also escape \`:\` → \`${COLON_ESCAPE}\`, and trim spaces at both ends.`}`,
		'- Escape each character once, in the label as you mean it. Do not escape the `#` and `;` of an escape again.',
		'',
		`${terms.nodes} (one line each):`,
		'',
		...definition.shapes.map((shape) => `- ${shape.name}: \`${shape.line('n1', 'Label')}\`${keepsLabel(shape) ? '' : ' (no label)'}`),
		...(graph
			? [
					'',
					`${graph.terms.links} (one line each, without and with a label):`,
					'',
					...graph.links.map((style) => `- ${style.name}: \`${style.line('n1', 'n2', '')}\`, \`${style.line('n1', 'n2', 'Label')}\``),
					...(graph.linkEnds ? [`- A ${graph.terms.link} can also start at ${endList(graph.linkEnds.from)} and end at ${endList(graph.linkEnds.to)}. These are not ${terms.node} ids.`] : []),
				]
			: []),
		'',
		'Example:',
		'',
		'```mermaid',
		generateMermaid(sample),
		'```',
		'',
		'## Or Diagram JSON',
		'',
		`Instead of Mermaid you can reply with one Diagram JSON object. Labels in JSON are plain text: do not escape them.${quotesEveryLabel ? '' : ' Labels have no spaces at either end.'}`,
		'',
		`- \`type\`: \`"${definition.id}"\`.`,
		definition.directions
			? `- \`direction\`: ${orList(definition.directions.map((d) => `\`"${d.id}"\``))}.`
			: '- `direction`: `""` (this type has no direction).',
		`- \`nodes\`: \`{ "id": "n1", "label": "…", "shape": "…" }\`. \`shape\` is ${orList(definition.shapes.map((shape) => `\`"${shape.id}"\``))}.${unlabeled.length > 0 ? ` A ${orList(unlabeled.map((shape) => `\`"${shape.id}"\``))} has \`"label": ""\`.` : ''}${graph ? '' : ` Every ${terms.node} except the root has \`"parent": "<id of its parent>"\`.`}`,
		graph
			? `- \`links\`: \`{ "from": "n1", "to": "n2", "style": "…", "label": "…" }\`. \`style\` is ${orList(graph.links.map((style) => `\`"${style.id}"\``))}. \`label\` may be left out.${graph.linkEnds ? ` \`from\` can also be ${orList(graph.linkEnds.from.map((end) => `\`"${end.id}"\``))}, and \`to\` ${orList(graph.linkEnds.to.map((end) => `\`"${end.id}"\``))}.` : ''}`
			: '- `links`: `[]`.',
		'',
		'Example:',
		'',
		'```json',
		jsonExample(sample),
		'```',
		'',
		'## Your reply',
		'',
		'Reply with one ```mermaid block and nothing else, or with one JSON object and nothing else. Do not explain the diagram.',
		'',
		PROMPT_REQUEST,
	];
	return lines.join('\n');
}

/** 状態遷移図の choice のように、ラベルを書かない形か（JSON の見本でも、ラベルは空で送る）。 */
function keepsLabel(shape: NodeShape): boolean {
	return shape.parse(shape.line('n1', 'Label'))?.label === 'Label';
}

/** Diagram JSON の見本。ノードと辺は 1 行に 1 つ（読みやすく、写しやすく）。 */
function jsonExample(diagram: Diagram): string {
	const items = (values: readonly object[]) => values.map((value, i) => `    ${JSON.stringify(value)}${i < values.length - 1 ? ',' : ''}`);
	return [
		'{',
		`  "type": ${JSON.stringify(diagram.type)},`,
		`  "direction": ${JSON.stringify(diagram.direction)},`,
		'  "nodes": [',
		...items(diagram.nodes),
		'  ],',
		`  "links": [${diagram.links.length === 0 ? ']' : ''}`,
		...(diagram.links.length === 0 ? [] : [...items(diagram.links), '  ]']),
		'}',
	].join('\n');
}

/** 状態遷移図の `[*]` のような、ノードのほかに辺の端に選べる物。 */
function endList(choices: readonly Choice[]): string {
	return orList(choices.map((choice) => `\`${choice.id}\` (${choice.name})`));
}

function code(text: string): string {
	return text === '`' ? '`` ` ``' : `\`${text}\``;
}

function orList(items: readonly string[]): string {
	if (items.length < 3) return items.join(' or ');
	return `${items.slice(0, -1).join(', ')}, or ${items[items.length - 1]}`;
}

function capitalize(term: string): string {
	return term.charAt(0).toUpperCase() + term.slice(1);
}
