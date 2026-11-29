import { App, normalizePath, TFile } from 'obsidian';
import { freeFileName } from './core/file-name';
import { addNode, EMPTY_CANVAS, NODE_SIZE, type NodeContent, nextPosition, parseCanvas, rectsOf, serializeCanvas } from './core/canvas-json';

/**
 * 開いている Canvas の view が持つ `canvas`（型の無い内部 API）のうち、使う分。
 * 1.15.1 で `createFileNode`／`createTextNode` は `{ pos, size }` の `pos` を左上として置き、`save` が false でなければ保存を頼む。
 */
interface CanvasApi {
	getData(): { nodes?: unknown };
	createFileNode(options: { file: TFile; pos: { x: number; y: number }; size: { width: number; height: number }; save: boolean; focus: boolean }): unknown;
	createTextNode(options: { text: string; pos: { x: number; y: number }; size: { width: number; height: number }; save: boolean; focus: boolean }): unknown;
}

/** 置く先。開いている Canvas は内部 API で、開いていなければファイルの JSON を直す。 */
type Destination = { via: 'view'; canvas: CanvasApi } | { via: 'file' } | { via: 'unsupported' };

/** 送り先の候補。開いている Canvas を上に、続けてほかの `.canvas` を更新日時の新しい順に。 */
export function canvasFiles(app: App): { open: TFile[]; others: TFile[] } {
	const open: TFile[] = [];
	for (const leaf of app.workspace.getLeavesOfType('canvas')) {
		const file = fileOfLeaf(app, leaf.getViewState().state?.file);
		if (file && !open.includes(file)) open.push(file);
	}
	const others = app.vault.getFiles()
		.filter((file) => file.extension === 'canvas' && !open.includes(file))
		.sort((a, b) => b.stat.mtime - a.stat.mtime);
	return { open, others };
}

/** `note` と同じフォルダに `<ノート名>.canvas`（あれば番号を付けて）を空の Canvas で作る。 */
export async function createCanvasNextTo(app: App, note: TFile): Promise<TFile> {
	const folder = note.parent ?? app.vault.getRoot();
	const name = freeFileName(note.basename, '.canvas', folder.children.map((child) => child.name));
	return app.vault.create(normalizePath(folder.isRoot() ? name : `${folder.path}/${name}`), EMPTY_CANVAS);
}

/** 置くノード。file ノードは部品ノートそのもの（JSON にはそのパスを書く）、text ノードは写す Markdown。 */
export type CanvasContent = { kind: 'file'; file: TFile } | { kind: 'text'; text: string };

/**
 * `target` の Canvas に `content` のノードを置く。既存のノードの右隣に 400×300 で。
 * 開いている Canvas は未保存の状態を持つので、ファイルを直接書かずに view の内部 API で置く。
 * 開いていなければ `vault.process` で読み・足し・書きを 1 回で済ませる。
 */
export async function placeOnCanvas(app: App, target: TFile, content: CanvasContent): Promise<void> {
	const destination = destinationOf(app, target);
	if (destination.via === 'unsupported') {
		throw new Error(`Easy Mermaid can't add to ${target.path} while it is open in this version of Obsidian. Close it and try again.`);
	}
	if (destination.via === 'view') {
		const { canvas } = destination;
		const nodes = canvas.getData().nodes;
		const pos = nextPosition(rectsOf(Array.isArray(nodes) ? nodes : []));
		const size = { ...NODE_SIZE };
		if (content.kind === 'file') canvas.createFileNode({ file: content.file, pos, size, save: true, focus: false });
		else canvas.createTextNode({ text: content.text, pos, size, save: true, focus: false });
		return;
	}
	const json: NodeContent = content.kind === 'file' ? { kind: 'file', file: content.file.path } : content;
	await app.vault.process(target, (text) => {
		const parsed = parseCanvas(text);
		if (!parsed.ok) throw new Error(`${target.path} ${parsed.reason}, so nothing was added to it.`);
		return serializeCanvas(addNode(parsed.canvas, json).canvas);
	});
}

/**
 * `target` を開いている view の内部 API。後回しで読み込まれていないタブしか無ければ、ファイルとして扱う（読み込むときにファイルを読む）。
 * 読み込まれた view に使える API が無ければ、ファイルも書かない（view の保存が、書いた物を上書きするため）。
 */
function destinationOf(app: App, target: TFile): Destination {
	for (const leaf of app.workspace.getLeavesOfType('canvas')) {
		if (leaf.isDeferred || fileOfLeaf(app, leaf.getViewState().state?.file) !== target) continue;
		const { canvas } = leaf.view as { canvas?: unknown };
		return isCanvasApi(canvas) ? { via: 'view', canvas } : { via: 'unsupported' };
	}
	return { via: 'file' };
}

function isCanvasApi(value: unknown): value is CanvasApi {
	if (typeof value !== 'object' || value === null) return false;
	const api = value as Record<string, unknown>;
	return ['getData', 'createFileNode', 'createTextNode'].every((name) => typeof api[name] === 'function');
}

function fileOfLeaf(app: App, path: unknown): TFile | null {
	return typeof path === 'string' ? app.vault.getFileByPath(path) : null;
}
