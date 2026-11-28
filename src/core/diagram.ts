// 図の種類に共通の定義の形と、GUI が組み立てる中間の形。
// 図の種類を足すときは、DiagramDefinition を 1 つ書いて src/core/diagrams/index.ts に並べる。

export interface Choice {
	readonly id: string;
	readonly name: string;
}

export interface NodeShape extends Choice {
	readonly open: string;
	readonly close: string;
}

export interface LinkStyle extends Choice {
	readonly arrow: string;
}

/** 選択肢が 1 つも無い定義は作れない（モーダルが最初の選択肢を既定にするため）。 */
export type NonEmpty<T> = readonly [T, ...T[]];

export interface DiagramDefinition {
	readonly id: string;
	readonly name: string;
	/** 1 行目に書く図の種類のキーワード（例 `flowchart`）。 */
	readonly keyword: string;
	readonly directions: NonEmpty<Choice>;
	readonly shapes: NonEmpty<NodeShape>;
	readonly links: NonEmpty<LinkStyle>;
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
	direction: string;
	nodes: DiagramNode[];
	links: DiagramLink[];
}

/** ドロップダウンに渡す `{ id: 表示名 }`。 */
export function choiceOptions(choices: readonly Choice[]): Record<string, string> {
	return Object.fromEntries(choices.map((c) => [c.id, c.name]));
}

/** 設定の既定の向きが、その図の種類で選べるならそれを、選べなければ最初の向きを使う。 */
export function pickDirection(definition: DiagramDefinition, preferred: string): string {
	return definition.directions.some((d) => d.id === preferred) ? preferred : definition.directions[0].id;
}

/** id で引く。定義に無い id は GUI と定義の食い違いなので、黙らずに投げる。 */
export function findById<T extends Choice>(items: readonly T[], id: string, what: string): T {
	const found = items.find((item) => item.id === id);
	if (!found) throw new Error(`Unknown ${what}: ${id}`);
	return found;
}
