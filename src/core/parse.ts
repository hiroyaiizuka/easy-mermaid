import type { Diagram, DiagramDefinition, DiagramLink, DiagramNode, GraphDefinition, TreeDefinition } from './diagram';
import { DIAGRAMS } from './diagrams';
import { generateMermaid, INDENT, TREE_INDENT } from './generate';

/** 自分が振るノードの id（`n1`, `n2`…）。番号は、GUI が数として足していける桁まで。 */
const NODE_ID = /^n[1-9]\d{0,8}$/;

/**
 * このプラグインの GUI が作った Mermaid テキスト（generateMermaid の出力）を、GUI の中間の形に戻す。
 * 戻せなければ null（手書きの物・他のツールが書いた物・手で崩した物）。寛容にはしない。
 * 許すのは、行末の空白と空行だけ。戻した物を生成し直して同じテキストになることを、読めた条件にする。
 */
export function parseMermaid(source: string): Diagram | null {
	const lines = source.split('\n').map((line) => line.trimEnd()).filter((line) => line !== '');
	for (const definition of DIAGRAMS) {
		const diagram = parseAs(definition, lines);
		if (diagram && regenerates(diagram, lines)) return diagram;
	}
	return null;
}

function parseAs(definition: DiagramDefinition, lines: readonly string[]): Diagram | null {
	for (const direction of definition.directions?.map((d) => d.id) ?? ['']) {
		const header = definition.header(direction);
		if (!header.every((line, i) => lines[i] === (i === 0 ? line : INDENT + line))) continue;
		const body = lines.slice(header.length);
		if (!body.every((line) => line.startsWith(INDENT))) return null;
		const rest = body.map((line) => line.slice(INDENT.length));
		const parts = definition.structure === 'tree' ? parseTree(definition, rest) : parseGraph(definition, rest);
		return parts && singleLine(parts) ? { type: definition.id, direction, ...parts } : null;
	}
	return null;
}

type Parts = Pick<Diagram, 'nodes' | 'links'>;

function parseGraph(definition: GraphDefinition, lines: readonly string[]): Parts | null {
	const nodes: DiagramNode[] = [];
	const links: DiagramLink[] = [];
	for (const line of lines) {
		// ノードの行が先、辺の行が後（生成の順）。順が違えば、生成し直したときに食い違って断られる。
		const node = links.length === 0 ? parseNode(definition, line) : null;
		if (node) {
			nodes.push(node);
			continue;
		}
		const link = parseLink(definition, line);
		if (!link) return null;
		links.push(link);
	}
	if (!hasOwnIds(nodes)) return null;
	const ids = new Set(nodes.map((node) => node.id));
	const fromEnds = new Set(definition.linkEnds?.from.map((end) => end.id));
	const toEnds = new Set(definition.linkEnds?.to.map((end) => end.id));
	const known = links.every((link) => (ids.has(link.from) || fromEnds.has(link.from)) && (ids.has(link.to) || toEnds.has(link.to)));
	return known ? { nodes, links } : null;
}

function parseTree(definition: TreeDefinition, lines: readonly string[]): Parts | null {
	const nodes: DiagramNode[] = [];
	/** 深さごとの、今いる枝の話題。 */
	const path: DiagramNode[] = [];
	for (const line of lines) {
		const indent = line.length - line.trimStart().length;
		const depth = indent / TREE_INDENT.length;
		// 根は 1 つで最初の行だけ。深さは 1 段ずつしか増えない。
		if (!Number.isInteger(depth) || line.slice(0, indent) !== TREE_INDENT.repeat(depth)) return null;
		if (depth > path.length || (depth === 0 && nodes.length > 0)) return null;
		const node = parseNode(definition, line.slice(indent));
		if (!node) return null;
		const parent = path[depth - 1];
		if (parent) node.parent = parent.id;
		path.length = depth;
		path.push(node);
		nodes.push(node);
	}
	return hasOwnIds(nodes) ? { nodes, links: [] } : null;
}

function parseNode(definition: DiagramDefinition, line: string): DiagramNode | null {
	// 読めた物を書き直して同じ行になる形を選ぶ（形の記号が重なっても、取り違えない）。
	for (const shape of definition.shapes) {
		const read = shape.parse(line);
		if (read && shape.line(read.id, read.label) === line) return { id: read.id, label: read.label, shape: shape.id };
	}
	return null;
}

function parseLink(definition: GraphDefinition, line: string): DiagramLink | null {
	for (const style of definition.links) {
		const read = style.parse(line);
		if (read && style.line(read.from, read.to, read.label) === line) return { ...read, style: style.id };
	}
	return null;
}

/** ラベルに改行（`<br>`）が無い。GUI のラベルの欄は 1 行なので改行を書かず、開くと改行が黙って消えてしまう。 */
function singleLine({ nodes, links }: Parts): boolean {
	return [...nodes, ...links].every((item) => !item.label.includes('\n'));
}

/** ノードが 1 つ以上あり、どれも自分の振り方の id で、重ならない（GUI はノードの無い図を入れない）。 */
function hasOwnIds(nodes: readonly DiagramNode[]): boolean {
	return nodes.length > 0
		&& nodes.every((node) => NODE_ID.test(node.id))
		&& new Set(nodes.map((node) => node.id)).size === nodes.length;
}

/** 読めた形は定義の id だけを使い、木は根 1 つなので、生成が投げるのは定義か生成の誤り。黙らせない。 */
function regenerates(diagram: Diagram, lines: readonly string[]): boolean {
	return generateMermaid(diagram) === lines.join('\n');
}
