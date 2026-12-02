import type { Diagram, DiagramDefinition, DiagramLink, DiagramNode, GraphDefinition, TreeDefinition } from './diagram';
import { DIAGRAMS } from './diagrams';
import { generateMermaid, INDENT, TREE_INDENT } from './generate';

/** 自分が振るノードの id（`n1`, `n2`…）。番号は、GUI が数として足していける桁まで。 */
export function isNodeId(id: string): boolean {
	return /^n[1-9]\d{0,8}$/.test(id);
}

/** GUI で開けない理由。`line` は渡されたテキストの行（1 始まり。落とした空行も数える）、`field` は Diagram JSON の欄。 */
export interface Problem {
	message: string;
	line?: number;
	field?: string;
	/** その行に GUI が書く形（`Rectangle: n1["Label"]` など）。直す側が写して使う。 */
	expected?: string[];
}

/** 読めたら、中間の形と、それを生成し直したテキスト（行末の空白と空行を落とした物）。 */
export type MermaidReading = { ok: true; diagram: Diagram; source: string } | { ok: false; problems: Problem[] };

/**
 * このプラグインの GUI が作った Mermaid テキスト（generateMermaid の出力）を、GUI の中間の形に戻す。
 * 戻せなければ null（手書きの物・他のツールが書いた物・手で崩した物）。判定は readMermaid。
 */
export function parseMermaid(source: string): Diagram | null {
	const reading = readMermaid(source);
	return reading.ok ? reading.diagram : null;
}

interface Line {
	text: string;
	/** 渡されたテキストの行（1 始まり）。 */
	number: number;
}

/**
 * GUI が書いた形の Mermaid テキストを読み、読めなければどの行がどの形に合わないかを返す。寛容にはしない。
 * 許すのは、行末の空白と空行だけ。戻した物を生成し直して同じテキストになることを、読めた条件にする。
 * 行は `firstLine` から数える（ノートの中のブロックなら、ノートの行で返すため）。
 */
export function readMermaid(source: string, firstLine = 1): MermaidReading {
	// 部品ノートを読む側（locateFirstMermaidBlock）は `\r` も改行と読むので、ここでも改行にする。
	const lines = source.replace(/\r\n?/g, '\n').split('\n')
		.map((text, i) => ({ text: text.trimEnd(), number: i + firstLine }))
		.filter((line) => line.text !== '');
	if (lines.length === 0) return refuse({ message: 'The diagram is empty.' });
	const head = matchHeader(lines);
	if ('message' in head) return refuse(head);
	const { definition, direction } = head;
	const body = lines.slice(definition.header(direction).length);
	const unindented = body.find((line) => !line.text.startsWith(INDENT));
	if (unindented) return refuse(at(unindented, 'is not indented by 4 spaces. Every line after the first line starts with 4 spaces.'));
	const rest = body.map((line) => ({ ...line, text: line.text.slice(INDENT.length) }));
	const read = definition.structure === 'tree' ? readTree(definition, rest) : readGraph(definition, rest);
	if (!read.ok) return read;
	const diagram: Diagram = { type: definition.id, direction, nodes: read.nodes, links: read.links };
	// 読めた形は定義の id だけを使い、木は根 1 つなので、生成が投げるのは定義か生成の誤り。黙らせない。
	const generated = generateMermaid(diagram);
	const problem = regenerationProblem(generated.split('\n'), lines);
	return problem ? refuse(problem) : { ok: true, diagram, source: generated };
}

type Head = { definition: DiagramDefinition; direction: string };

/** 頭の行（状態遷移図は 2 行）が合う種類と向き。合わなければ、どの行が合わないか。 */
function matchHeader(lines: readonly Line[]): Head | Problem {
	const heads = DIAGRAMS.flatMap((definition) => (definition.directions?.map((d) => d.id) ?? [''])
		.map((direction) => ({ definition, direction, header: headerLines(definition, direction) })));
	const matched = heads.find(({ header }) => header.every((text, i) => lines[i]?.text === text));
	if (matched) return matched;
	const first = lines[0] as Line;
	const started = heads.filter(({ header }) => header[0] === first.text);
	if (started.length === 0) {
		return at(first, 'is not a first line the GUI writes.', unique(heads.map(({ header }) => header[0] as string)));
	}
	// 1 行目は合い、2 行目（状態遷移図の向き）が合わない。
	const expected = unique(started.map(({ header }) => header[1] ?? ''));
	const second = lines[1];
	if (!second) return { message: `The diagram ends after line ${first.number}. The next line gives the direction.`, expected };
	return at(second, 'is not the direction line the GUI writes after the first line.', expected);
}

function headerLines(definition: DiagramDefinition, direction: string): string[] {
	return definition.header(direction).map((line, i) => (i === 0 ? line : INDENT + line));
}

type Parts = { ok: true; nodes: DiagramNode[]; links: DiagramLink[] };

interface Read<T> {
	item: T;
	line: Line;
}

function readGraph(definition: GraphDefinition, lines: readonly Line[]): Parts | { ok: false; problems: Problem[] } {
	const nodes: Read<DiagramNode>[] = [];
	const links: Read<DiagramLink>[] = [];
	const problems: Problem[] = [];
	const { terms } = definition;
	const forms = lineForms(definition);
	for (const line of lines) {
		// ノードの行が先、辺の行が後（生成の順）。
		const node = links.length === 0 ? parseNode(definition, line.text) : null;
		if (node) {
			nodes.push({ item: node, line });
			continue;
		}
		const link = parseLink(definition, line.text);
		if (link) {
			links.push({ item: link, line });
			continue;
		}
		problems.push(links.length > 0 && parseNode(definition, line.text)
			? at(line, `is a ${terms.node} line after a ${terms.link} line. Write every ${terms.node} line before the ${terms.link} lines.`)
			: at(line, `matches no ${definition.name.toLowerCase()} ${terms.node} line or ${terms.link} line.`, forms));
	}
	// 読めなかった行があっても、読めた行の id とラベルは確かめる（直す回数を減らす）。
	// つながる先は、読めなかった行がノードの行だったかもしれないので、全部読めたときだけ確かめる。
	const allRead = problems.length === 0;
	problems.push(...idProblems(definition, nodes, { empty: allRead }));
	if (allRead) problems.push(...endProblems(definition, nodes, links));
	problems.push(...lineBreakProblems([...nodes, ...links]));
	if (problems.length > 0) return { ok: false, problems: byLine(problems) };
	return { ok: true, nodes: nodes.map(({ item }) => item), links: links.map(({ item }) => item) };
}

function endProblems(definition: GraphDefinition, nodes: readonly Read<DiagramNode>[], links: readonly Read<DiagramLink>[]): Problem[] {
	const problems: Problem[] = [];
	const ids = new Set(nodes.map(({ item }) => item.id));
	const ends = (side: 'from' | 'to') => new Set(definition.linkEnds?.[side].map((end) => end.id));
	const fromEnds = ends('from');
	const toEnds = ends('to');
	for (const { item, line } of links) {
		for (const [side, id, extra] of [['from', item.from, fromEnds], ['to', item.to, toEnds]] as const) {
			if (ids.has(id) || extra.has(id)) continue;
			const also = extra.size > 0 ? ` or ${[...extra].join(', ')}` : '';
			problems.push(at(line, `links ${side} "${id}", which is not the id of a ${definition.terms.node} line${also}.`));
		}
	}
	return problems;
}

function readTree(definition: TreeDefinition, lines: readonly Line[]): Parts | { ok: false; problems: Problem[] } {
	const nodes: Read<DiagramNode>[] = [];
	const problems: Problem[] = [];
	/** 深さごとの、今いる枝の話題（読めなかった話題は null。その下の話題も読み続けて、理由を全部返す）。 */
	const path: (DiagramNode | null)[] = [];
	const { terms } = definition;
	const name = definition.name.toLowerCase();
	for (const line of lines) {
		const indent = line.text.length - line.text.trimStart().length;
		const depth = indent / TREE_INDENT.length;
		if (!Number.isInteger(depth) || line.text.slice(0, indent) !== TREE_INDENT.repeat(depth)) {
			problems.push(at(line, `is indented by ${indent} characters after the first 4 spaces. Each level of the tree adds 2 spaces.`));
			// 下の行を、近い深さ（切り捨て）の読めない話題の下として読み続ける（この行のせいで、正しい行を断らない）。
			path.length = Math.min(Math.floor(depth), path.length);
			path.push(null);
			continue;
		}
		// 根は 1 つで最初の行だけ。深さは 1 段ずつしか増えない。
		if (depth > path.length) {
			problems.push(at(line, `is indented more than one level below the ${terms.node} above it.`));
			continue;
		}
		if (depth === 0 && path.length > 0) problems.push(at(line, `is a second root. A ${name} has one root ${terms.node}, on the first line after the header.`));
		const node = parseNode(definition, line.text.slice(indent));
		if (!node) problems.push(at(line, `matches no ${name} ${terms.node} line.`, lineForms(definition)));
		const parent = path[depth - 1];
		if (node && parent) node.parent = parent.id;
		path.length = depth;
		path.push(node);
		if (node) nodes.push({ item: node, line });
	}
	problems.push(...idProblems(definition, nodes, { empty: problems.length === 0 }), ...lineBreakProblems(nodes));
	return problems.length > 0 ? { ok: false, problems: byLine(problems) } : { ok: true, nodes: nodes.map(({ item }) => item), links: [] };
}

function parseNode(definition: DiagramDefinition, text: string): DiagramNode | null {
	// 読めた物を書き直して同じ行になる形を選ぶ（形の記号が重なっても、取り違えない）。
	for (const shape of definition.shapes) {
		const read = shape.parse(text);
		if (read && shape.line(read.id, read.label) === text) return { id: read.id, label: read.label, shape: shape.id };
	}
	return null;
}

function parseLink(definition: GraphDefinition, text: string): DiagramLink | null {
	for (const style of definition.links) {
		const read = style.parse(text);
		if (read && style.line(read.from, read.to, read.label) === text) return { ...read, style: style.id };
	}
	return null;
}

/** ノードが 1 つ以上あり（`empty` のときだけ見る）、どれも自分の振り方の id で、重ならない（GUI はノードの無い図を入れない）。 */
function idProblems(definition: DiagramDefinition, nodes: readonly Read<DiagramNode>[], { empty }: { empty: boolean }): Problem[] {
	if (nodes.length === 0) return empty ? [{ message: `The diagram has no ${definition.terms.nodes.toLowerCase()}.` }] : [];
	const problems: Problem[] = [];
	const seen = new Set<string>();
	for (const { item, line } of nodes) {
		if (!isNodeId(item.id)) problems.push(at(line, `uses the id "${item.id}". ${ID_RULE}`));
		else if (seen.has(item.id)) problems.push(at(line, `uses the id ${item.id} again. Each ${definition.terms.node} needs its own id.`));
		seen.add(item.id);
	}
	return problems;
}

/** GUI で開けるノードの id の決まり。Diagram JSON の断りにも使う。 */
export const ID_RULE = 'The GUI opens only ids n1, n2, n3, … (n and a number from 1 that does not start with 0, up to 9 digits).';

/** ラベルに改行（`<br>`）が無い。GUI のラベルの欄は 1 行なので改行を書かず、開くと改行が黙って消えてしまう。 */
function lineBreakProblems(items: readonly Read<{ label: string }>[]): Problem[] {
	return items.filter(({ item }) => item.label.includes('\n'))
		.map(({ line }) => at(line, `has a line break (<br>) in a label. ${LINE_BREAK_RULE}`));
}

export const LINE_BREAK_RULE = 'The GUI\'s label field holds one line.';

/** 生成し直した行が、読んだ行と同じか。違えば最初に食い違う行。 */
function regenerationProblem(generated: readonly string[], lines: readonly Line[]): Problem | null {
	const i = generated.findIndex((text, j) => lines[j]?.text !== text);
	const line = lines[i];
	if (line) return at(line, 'is not written the way the GUI writes it.', [generated[i] as string]);
	if (i !== -1) return { message: 'The diagram ends before the GUI would end it.', expected: generated.slice(i) };
	const extra = lines[generated.length];
	return extra ? at(extra, 'is extra. The GUI would end the diagram before it.') : null;
}

/** 定義の形と辺を、写して使える 1 行ずつにする（`Rectangle: n1["Label"]`）。 */
function lineForms(definition: DiagramDefinition): string[] {
	const shapes = definition.shapes.map((shape) => `${shape.name}: ${shape.line('n1', 'Label')}`);
	if (definition.structure === 'tree') return shapes;
	return [...shapes, ...definition.links.map((style) => `${style.name}: ${style.line('n1', 'n2', 'Label')}`)];
}

/** 行の順に並べる（行の無い理由は最後）。 */
function byLine(problems: readonly Problem[]): Problem[] {
	return [...problems].sort((a, b) => (a.line ?? Infinity) - (b.line ?? Infinity));
}

function at(line: Line, what: string, expected?: string[]): Problem {
	return { message: `Line ${line.number} ${what}`, line: line.number, ...(expected ? { expected } : {}) };
}

function refuse(...problems: Problem[]): { ok: false; problems: Problem[] } {
	return { ok: false, problems };
}

function unique(items: readonly string[]): string[] {
	return [...new Set(items)];
}
