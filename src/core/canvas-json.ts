/**
 * `.canvas` のファイル（JSON Canvas 1.0、https://jsoncanvas.org/spec/1.0/）を読み、ノードを 1 つ足す。
 * 知らないキー（辺や、ほかのプラグインが足したキー）は読んだままの値で書き戻す。
 */

/** ノードの置き場と大きさ。JSON Canvas ではノードに必須。 */
export interface Rect {
	x: number;
	y: number;
	width: number;
	height: number;
}

export interface CanvasNode extends Rect {
	id: string;
	type: string;
	[key: string]: unknown;
}

/** 読んだ Canvas。`nodes` 以外のキーは、読んだ物をそのまま持つ。 */
export interface CanvasDoc {
	nodes: CanvasNode[];
	[key: string]: unknown;
}

export type CanvasParse = { ok: true; canvas: CanvasDoc } | { ok: false; reason: string };

/** 置くノードの中身。`file` は部品ノートへの参照（元を直すと追いつく）、`text` は写し。 */
export type NodeContent = { kind: 'file'; file: string } | { kind: 'text'; text: string };

/** 新しく置くノードの大きさ。 */
export const NODE_SIZE = { width: 400, height: 300 } as const;
/** 既存のノードの右隣に置くときの間。 */
export const NODE_GAP = 40;

/** 空の Canvas の中身。新しい `.canvas` を作るときに書く。 */
export const EMPTY_CANVAS = '{"nodes":[],"edges":[]}';

/** `.canvas` の文字列を読む。空のファイルは空の Canvas。読めない物は理由を返し、書き換えない。 */
export function parseCanvas(text: string): CanvasParse {
	if (text.trim() === '') return { ok: true, canvas: { nodes: [] } };
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		return { ok: false, reason: 'is not valid JSON' };
	}
	if (!isObject(data)) return { ok: false, reason: 'is not a JSON object' };
	const { nodes = [], edges = [] } = data;
	if (!Array.isArray(nodes)) return { ok: false, reason: 'has "nodes" that is not a list' };
	if (!Array.isArray(edges)) return { ok: false, reason: 'has "edges" that is not a list' };
	if (!nodes.every(isNode)) return { ok: false, reason: 'has a node without an id, type, position, or size' };
	return { ok: true, canvas: { ...data, nodes } };
}

/** Obsidian の Canvas と同じくタブで字下げして書く。 */
export function serializeCanvas(canvas: CanvasDoc): string {
	return JSON.stringify(canvas, null, '\t');
}

/** 新しいノードの左上。既存のノード全体を囲む矩形の右隣（上の辺をそろえる）。ノードが無ければ原点。 */
export function nextPosition(rects: readonly Rect[]): { x: number; y: number } {
	if (rects.length === 0) return { x: 0, y: 0 };
	const maxX = Math.max(...rects.map((rect) => rect.x + rect.width));
	const minY = Math.min(...rects.map((rect) => rect.y));
	return { x: maxX + NODE_GAP, y: minY };
}

/** `nodes` のうち、置き場と大きさが数で書かれている物。開いている Canvas の `getData()` を読むときに使う。 */
export function rectsOf(nodes: readonly unknown[]): Rect[] {
	return nodes.filter(isRect);
}

/** 16 桁の小文字 16 進の id。`taken` にある物は避ける（Obsidian が振る id と同じ形）。 */
export function newNodeId(taken: ReadonlySet<string>, random: () => number = Math.random): string {
	for (;;) {
		const id = Array.from({ length: 16 }, () => Math.floor(random() * 16).toString(16)).join('');
		if (!taken.has(id)) return id;
	}
}

export function makeNode(content: NodeContent, at: { x: number; y: number }, id: string): CanvasNode {
	const base = { id, x: at.x, y: at.y, width: NODE_SIZE.width, height: NODE_SIZE.height };
	return content.kind === 'file' ? { ...base, type: 'file', file: content.file } : { ...base, type: 'text', text: content.text };
}

/** `canvas` の既存のノードの右隣に `content` のノードを足した Canvas。ほかのキーとノードはそのまま。 */
export function addNode(canvas: CanvasDoc, content: NodeContent, random?: () => number): { canvas: CanvasDoc; node: CanvasNode } {
	const node = makeNode(content, nextPosition(canvas.nodes), newNodeId(new Set(canvas.nodes.map((n) => n.id)), random));
	return { canvas: { ...canvas, nodes: [...canvas.nodes, node] }, node };
}

/** Canvas の名前（`.canvas` と番号の前）の UTF-8 のバイト数の上限。部品ノートの名前と同じく、ファイル名の上限 255 バイトに余裕を残す。 */
export const MAX_CANVAS_NAME_BYTES = 200;

/**
 * `existing`（同じフォルダのファイル名）に無い `<base>.canvas`。あれば ` 2` から番号を付ける。大文字と小文字は区別しない。
 * ノートの名前が長いときは、`.canvas` を足してもファイル名に収まるよう、文字の切れ目で縮める。
 */
export function freeCanvasName(base: string, existing: readonly string[]): string {
	const name = cutToBytes(base, MAX_CANVAS_NAME_BYTES);
	const taken = new Set(existing.map((file) => file.normalize('NFC').toLowerCase()));
	const isFree = (candidate: string) => !taken.has(`${candidate}.canvas`.normalize('NFC').toLowerCase());
	if (isFree(name)) return `${name}.canvas`;
	for (let n = 2; ; n++) {
		if (isFree(`${name} ${n}`)) return `${name} ${n}.canvas`;
	}
}

function cutToBytes(text: string, limit: number): string {
	const encoder = new TextEncoder();
	let cut = '';
	let size = 0;
	for (const char of text) {
		size += encoder.encode(char).length;
		if (size > limit) break;
		cut += char;
	}
	return cut;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRect(value: unknown): value is Rect {
	return isObject(value) && ['x', 'y', 'width', 'height'].every((key) => Number.isFinite(value[key]));
}

function isNode(value: unknown): value is CanvasNode {
	return isObject(value) && isRect(value) && typeof value.id === 'string' && value.id !== '' && typeof value.type === 'string';
}
