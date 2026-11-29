// 図の種類に共通の定義の形と、GUI が組み立てる中間の形。
// 図の種類を足すときは、DiagramDefinition を 1 つ書いて src/core/diagrams/index.ts に並べる。
// 行の書式（1 行目・ノードの行・辺の行）は定義が持ち、generate.ts は呼んで並べるだけにする。

export interface Choice {
	readonly id: string;
	readonly name: string;
}

export interface NodeShape extends Choice {
	/** ラベルはそのまま渡す。逃がすのは書式の側（引用符で囲めるかが図の種類で違うため）。 */
	line(id: string, label: string): string;
	/**
	 * line の逆。字下げを除いた 1 行を読み、この形の行でなければ null。
	 * 読めた物を line に渡し直して同じ行になるかは、読み取り（parse.ts）が確かめる。
	 */
	parse(line: string): { id: string; label: string } | null;
}

export interface LinkStyle extends Choice {
	/** ラベルはそのまま渡す。空白だけならラベル無しとして扱う。 */
	line(from: string, to: string, label: string): string;
	/** line の逆。字下げを除いた 1 行を読み、この形の行でなければ null。 */
	parse(line: string): { from: string; to: string; label: string } | null;
}

/** 選択肢が 1 つも無い定義は作れない（モーダルが最初の選択肢を既定にするため）。 */
export type NonEmpty<T> = readonly [T, ...T[]];

interface BaseDefinition {
	readonly id: string;
	readonly name: string;
	/** 無い図（シーケンス図・マインドマップ）では、向きを選ばせない。 */
	readonly directions?: NonEmpty<Choice>;
	/** ノードの行より前に書く行。2 行目からは字下げされる。 */
	header(direction: string): NonEmpty<string>;
	readonly shapes: NonEmpty<NodeShape>;
	/**
	 * モーダルを新しく開いたときに入れておく小さな見本。呼ぶたびに新しい物を返す（GUI が書き換えるため）。
	 * 言葉を替えるときは、ここを差し替えるだけで済む。
	 */
	sample(): DiagramContent;
}

/** ノードと、ノードをつなぐ辺で組む図（フローチャート・シーケンス図・状態遷移図）。 */
export interface GraphDefinition extends BaseDefinition {
	readonly structure: 'graph';
	/** 画面に出す呼び名。単数は小文字（`participant`）、複数は見出しの形（`Participants`）。 */
	readonly terms: { readonly node: string; readonly nodes: string; readonly link: string; readonly links: string };
	readonly links: NonEmpty<LinkStyle>;
	/** ノードのほかに辺の始点・終点に選べる物（状態遷移図の `[*]`）。id がそのまま記法に入る。 */
	readonly linkEnds?: { readonly from: readonly Choice[]; readonly to: readonly Choice[] };
}

/** 根 1 つから枝分かれする木（マインドマップ）。辺は無く、親子は DiagramNode.parent で表して字下げで書く。 */
export interface TreeDefinition extends BaseDefinition {
	readonly structure: 'tree';
	readonly terms: { readonly node: string; readonly nodes: string };
}

export type DiagramDefinition = GraphDefinition | TreeDefinition;

export interface DiagramNode {
	id: string;
	label: string;
	shape: string;
	/** 木でだけ使う。根には無い。同じ親の子は nodes の並びの順に出る。 */
	parent?: string;
}

export interface DiagramLink {
	from: string;
	to: string;
	style: string;
	label: string;
}

export interface Diagram {
	type: string;
	/** 向きの無い図では空文字。 */
	direction: string;
	nodes: DiagramNode[];
	/** 木では空。 */
	links: DiagramLink[];
}

/** 図の中身。種類と向きは、開いた場所（モーダル）が決める。 */
export type DiagramContent = Pick<Diagram, 'nodes' | 'links'>;

export interface TreeEntry {
	node: DiagramNode;
	/** 根が 0。 */
	depth: number;
}

/**
 * 木を根から深さ優先でたどった並び。生成とモーダルの行の並びが同じ物を使う。
 * 話題が無ければ空。根が 1 つでない・親が無い・親をたどって根に着かない（循環）は、GUI と定義の食い違いなので投げる。
 */
export function treeOrder(nodes: readonly DiagramNode[]): TreeEntry[] {
	if (nodes.length === 0) return [];
	const roots = nodes.filter((node) => node.parent === undefined);
	const [root, ...others] = roots;
	if (!root || others.length > 0) throw new Error(`A tree needs exactly one root, but it has ${roots.length}`);
	const children = new Map<string, DiagramNode[]>(nodes.map((node) => [node.id, []]));
	for (const node of nodes) {
		if (node.parent === undefined) continue;
		const siblings = children.get(node.parent);
		if (!siblings) throw new Error(`Unknown parent: ${node.parent}`);
		siblings.push(node);
	}
	const order: TreeEntry[] = [];
	const visit = (node: DiagramNode, depth: number): void => {
		order.push({ node, depth });
		for (const child of children.get(node.id) ?? []) visit(child, depth + 1);
	};
	visit(root, 0);
	// 親が 1 つずつなので、根から届かない物は親をたどると輪になっている。
	if (order.length < nodes.length) {
		const reached = new Set(order.map((entry) => entry.node));
		const lost = nodes.filter((node) => !reached.has(node)).map((node) => node.id);
		throw new Error(`Not under the root (a loop of parents): ${lost.join(', ')}`);
	}
	return order;
}

/** ドロップダウンに渡す `{ id: 表示名 }`。 */
export function choiceOptions(choices: readonly Choice[]): Record<string, string> {
	return Object.fromEntries(choices.map((c) => [c.id, c.name]));
}

/** 設定の既定の向きが、その図の種類で選べるならそれを、選べなければ最初の向きを使う。向きの無い図では空文字。 */
export function pickDirection(definition: DiagramDefinition, preferred: string): string {
	return definition.directions ? pickChoice(definition.directions, preferred) : '';
}

/** 選べる id ならそれを、選べなければ最初の id を返す。 */
export function pickChoice(choices: NonEmpty<Choice>, preferred: string): string {
	return choices.some((c) => c.id === preferred) ? preferred : choices[0].id;
}

/** id で引く。定義に無い id は GUI と定義の食い違いなので、黙らずに投げる。 */
export function findById<T extends Choice>(items: readonly T[], id: string, what: string): T {
	const found = items.find((item) => item.id === id);
	if (!found) throw new Error(`Unknown ${what}: ${id}`);
	return found;
}
