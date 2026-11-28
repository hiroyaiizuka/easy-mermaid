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

export interface DiagramDefinition {
	readonly id: string;
	readonly name: string;
	/** 1 行目に書く図の種類のキーワード（例 `flowchart`）。 */
	readonly keyword: string;
	readonly directions: readonly Choice[];
	readonly shapes: readonly NodeShape[];
	readonly links: readonly LinkStyle[];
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
