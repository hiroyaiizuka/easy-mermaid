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
}

export interface LinkStyle extends Choice {
	/** ラベルはそのまま渡す。空白だけならラベル無しとして扱う。 */
	line(from: string, to: string, label: string): string;
}

/** 選択肢が 1 つも無い定義は作れない（モーダルが最初の選択肢を既定にするため）。 */
export type NonEmpty<T> = readonly [T, ...T[]];

export interface DiagramDefinition {
	readonly id: string;
	readonly name: string;
	/** 画面に出す呼び名。単数は小文字（`participant`）、複数は見出しの形（`Participants`）。 */
	readonly terms: { readonly node: string; readonly nodes: string; readonly link: string; readonly links: string };
	/** 無い図（シーケンス図）では、向きを選ばせない。 */
	readonly directions?: NonEmpty<Choice>;
	/** ノードの行より前に書く行。2 行目からは字下げされる。 */
	header(direction: string): NonEmpty<string>;
	readonly shapes: NonEmpty<NodeShape>;
	readonly links: NonEmpty<LinkStyle>;
	/** ノードのほかに辺の始点・終点に選べる物（状態遷移図の `[*]`）。id がそのまま記法に入る。 */
	readonly linkEnds?: { readonly from: readonly Choice[]; readonly to: readonly Choice[] };
}

export interface DiagramNode {
	id: string;
	label: string;
	shape: string;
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
	links: DiagramLink[];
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
