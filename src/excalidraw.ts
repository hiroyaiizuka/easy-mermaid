import { App, TFile, WorkspaceLeaf } from 'obsidian';
import type { Rect } from './core/canvas-json';
import { DRAWING_EXTENSION, type ExcalidrawPlacement, missingExcalidrawMessage, placementOrigin, shiftTo } from './core/excalidraw';
import { freeFileName } from './core/file-name';
import { fileOfLeaf } from './leaf-file';

/*
 * Excalidraw の境界。Excalidraw（`obsidian-excalidraw-plugin`）の ExcalidrawAutomate には型が無いので、使う呼び出しだけを
 * ここで型にし、ほかのモジュールからは `window.ExcalidrawAutomate` に触らない。
 * Mermaid の変換は Excalidraw Extras が持つが、Extras は呼び出し元のスタックを見る（`verifyCaller`）ので、
 * 必ず ExcalidrawAutomate の `addMermaid` 経由で呼ぶ（Extras を直接呼ばない）。
 * 確かめた版：Excalidraw 2.29.4・Extras 0.2.1（CI の E2E が入れる版。`e2e/obsidian/community-plugins.ts`）。
 */

export const EXCALIDRAW_PLUGIN_ID = 'obsidian-excalidraw-plugin';
export const EXCALIDRAW_EXTRAS_ID = 'excalidraw-extras';
const VIEW_TYPE = 'excalidraw';

/** 図面の要素のうち、読む分。 */
interface DrawingElement {
	id: string;
	type: string;
	x: number;
	y: number;
}

/** 開いている図面の view のうち、読む分。`isLoaded` はファイルの中身を読み終えると true になる。 */
export interface DrawingView {
	file: TFile | null;
	leaf: WorkspaceLeaf;
	excalidrawAPI: unknown;
	isLoaded: boolean;
	/** 変更の印が付いていればすぐ保存する（2.29.4。無い版には置かない。`openDrawing` が確かめる）。 */
	forceSave(silent: boolean, waitIfBusy: boolean): Promise<void>;
}

/** `window.ExcalidrawAutomate` と `getAPI()` が返す物のうち、使う呼び出し。 */
export interface Automate {
	getAPI(): Automate;
	reset(): void;
	destroy(): void;
	isExcalidrawFile(file: TFile): boolean;
	/**
	 * 図面を作ってパスを返す。`silent` なら開かない。`exactPath`（2.29.4 にある）はそのパスに作り、あれば失敗する。
	 * `exactPath` を知らない版でも同じ所に作れるよう、`filename` と `foldername` も渡す。
	 */
	create(params: { filename: string; foldername: string; exactPath: string; silent: true }): Promise<string>;
	setView(view: DrawingView): unknown;
	/** 作った要素の id の並び。失敗すれば理由の文か null。要素は既定でグループにまとまる。 */
	addMermaid(diagram: string): Promise<string[] | string | null>;
	/** 部品ノートの埋め込み（`[[部品]]` のリンク）。`setView` の後でないと null。 */
	addEmbeddable(topX: number, topY: number, width: number, height: number, url: undefined, file: TFile): string | null;
	getElement(id: string): DrawingElement;
	getBoundingBox(elements: readonly DrawingElement[]): { topX: number; topY: number; width: number; height: number };
	addElementsToView(repositionToCursor: boolean, save: boolean, newElementsOnTop: boolean): Promise<boolean>;
	getViewElements(): readonly DrawingElement[];
	viewZoomToElements(selectElements: boolean, elements: readonly DrawingElement[]): void;
}

const AUTOMATE_CALLS = [
	'getAPI', 'reset', 'destroy', 'isExcalidrawFile', 'create', 'setView', 'addMermaid', 'addEmbeddable',
	'getElement', 'getBoundingBox', 'addElementsToView', 'getViewElements', 'viewZoomToElements',
] as const;

function isAutomate(value: unknown): value is Automate {
	if (typeof value !== 'object' || value === null) return false;
	const api = value as Record<string, unknown>;
	return AUTOMATE_CALLS.every((name) => typeof api[name] === 'function');
}

/** Excalidraw と Extras がそろっていれば ExcalidrawAutomate、足りなければ知らせる文。実行のたびに見る。 */
export function findExcalidraw(app: App): { ok: true; automate: Automate } | { ok: false; message: string } {
	const automate = (window as unknown as { ExcalidrawAutomate?: unknown }).ExcalidrawAutomate;
	const plugins = (app as unknown as { plugins?: { plugins?: Record<string, unknown> } }).plugins?.plugins ?? {};
	const message = missingExcalidrawMessage({
		automate: isAutomate(automate),
		excalidraw: plugins[EXCALIDRAW_PLUGIN_ID] !== undefined,
		extras: plugins[EXCALIDRAW_EXTRAS_ID] !== undefined,
	});
	return message === null && isAutomate(automate) ? { ok: true, automate } : { ok: false, message: message ?? '' };
}

/** 送り先の候補。開いている図面を上に、続けてほかの図面を更新日時の新しい順に。 */
export function drawingFiles(app: App, automate: Automate): { open: TFile[]; others: TFile[] } {
	const open: TFile[] = [];
	for (const leaf of app.workspace.getLeavesOfType(VIEW_TYPE)) {
		const file = fileOfLeaf(app, leaf);
		if (file && !open.includes(file)) open.push(file);
	}
	const others = app.vault.getFiles()
		.filter((file) => (file.extension === 'md' || file.extension === 'excalidraw') && !open.includes(file) && automate.isExcalidrawFile(file))
		.sort((a, b) => b.stat.mtime - a.stat.mtime);
	return { open, others };
}

/** `note` と同じフォルダに `<ノート名>.excalidraw.md`（あれば番号を付けて）を空の図面で作る。開かない。 */
export async function createDrawingNextTo(app: App, automate: Automate, note: TFile): Promise<TFile> {
	const folder = note.parent ?? app.vault.getRoot();
	const name = freeFileName(note.basename, DRAWING_EXTENSION, folder.children.map((child) => child.name));
	const path = folder.isRoot() ? name : `${folder.path}/${name}`;
	const ea = automate.getAPI();
	try {
		ea.reset();
		const created = await ea.create({ filename: name, foldername: folder.isRoot() ? '/' : folder.path, exactPath: path, silent: true });
		const file = app.vault.getFileByPath(created);
		if (!file) throw new Error(`Excalidraw did not create ${path}.`);
		return file;
	} finally {
		ea.destroy();
	}
}

/** 読み込みを待つ上限。大きな図面でも数秒で読み終わる（CI の実測は 1 秒未満）。 */
const OPEN_TIMEOUT_MS = 20_000;

/**
 * `file` の図面の view。開いていればそのタブを前に出し、開いていなければ新しいタブで開く。
 * 要素を足す前に、ファイルの中身を読み終えるのを待つ（読み込みの途中で足すと、読み込みが上書きする）。
 * 読み込めないか、保存を頼めない版なら、ここで開いたタブを閉じて投げる。
 */
export async function openDrawing(app: App, file: TFile): Promise<DrawingView> {
	const open = app.workspace.getLeavesOfType(VIEW_TYPE).find((candidate) => fileOfLeaf(app, candidate) === file);
	const leaf = open ?? app.workspace.getLeaf('tab');
	if (open) await app.workspace.revealLeaf(open);
	else await leaf.setViewState({ type: VIEW_TYPE, state: { file: file.path }, active: true });
	const deadline = Date.now() + OPEN_TIMEOUT_MS;
	for (;;) {
		const view = leaf.view as unknown;
		const fail = (message: string) => {
			if (!open) leaf.detach();
			return new Error(message);
		};
		if (isReadyView(view, file)) {
			if (typeof view.forceSave !== 'function') throw fail('This version of Excalidraw cannot be asked to save the drawing. Update Excalidraw.');
			return view;
		}
		if (Date.now() > deadline) throw fail(`${file.path} did not open as an Excalidraw drawing.`);
		await sleep(100);
	}
}

function isReadyView(view: unknown, file: TFile): view is DrawingView {
	if (typeof view !== 'object' || view === null) return false;
	const candidate = view as Partial<DrawingView> & { getViewType?: () => string };
	return candidate.getViewType?.() === VIEW_TYPE && candidate.file === file && !!candidate.excalidrawAPI && candidate.isLoaded === true;
}

/** 図面に置く物。図形は部品の Mermaid テキストから、埋め込みは部品ノートを指す。 */
export type DrawingContent
	= | { kind: Extract<ExcalidrawPlacement, 'shapes'>; mermaid: string }
		| { kind: Extract<ExcalidrawPlacement, 'embed'>; file: TFile; size: { width: number; height: number } };

/**
 * `content` を図面に置き、保存して、置いた要素が見える所まで動かす。図面と、置いた要素の種類を返す。
 * 図形は先に変換し（`addMermaid` の結果をそのまま置く。種類で分岐しない。8 種のほかは画像 1 枚になる）、
 * 変換できてから `openView` で図面を開く（変換に失敗したときに、空の図面やタブを残さない）。
 * 置く位置は、開いた図面の既存の要素の右隣。
 */
export async function placeOnDrawing(automate: Automate, content: DrawingContent, openView: () => Promise<DrawingView>): Promise<{ drawing: TFile; types: string[] }> {
	const ea = automate.getAPI();
	try {
		ea.reset();
		const shapes = content.kind === 'shapes' ? await convert(ea, content.mermaid) : [];
		const view = await openView();
		const drawing = view.file;
		if (!drawing) throw new Error('The drawing closed before the part was placed.');
		ea.setView(view);
		const existing = ea.getViewElements();
		const origin = placementOrigin(existing.length === 0 ? null : boxOf(ea.getBoundingBox(existing)));
		const ids = content.kind === 'shapes' ? moveTo(ea, shapes, origin) : [addEmbed(ea, content, origin)];
		const types = ids.map((id) => ea.getElement(id).type);
		// `save: true` で足すと、変更の印が Excalidraw の onChange で後から付くため、その場の保存が「変更なし」で飛ばされ、
		// 次の自動保存（既定 60 秒）まで書かれない（CI の実測）。`save: false` はその場で印を付けるので、続けて保存を頼む。
		if (!(await ea.addElementsToView(false, false, true))) throw new Error('Excalidraw did not add the elements to the drawing.');
		// 足した後は失敗として扱わない（要素はもう画面にある）。保存できなければ Excalidraw の自動保存か閉じたときの保存に任せる。
		await view.forceSave(true, true).catch(() => undefined);
		ea.viewZoomToElements(false, ea.getViewElements().filter((element) => ids.includes(element.id)));
		return { drawing, types };
	} finally {
		ea.destroy();
	}
}

async function convert(ea: Automate, mermaid: string): Promise<string[]> {
	const result = await ea.addMermaid(mermaid);
	if (typeof result === 'string') throw new Error(`Excalidraw could not convert the diagram: ${result}`);
	if (!result || result.length === 0) throw new Error('Excalidraw made nothing from the diagram.');
	return result;
}

function moveTo(ea: Automate, ids: string[], origin: { x: number; y: number }): string[] {
	const elements = ids.map((id) => ea.getElement(id));
	const { dx, dy } = shiftTo(boxOf(ea.getBoundingBox(elements)), origin);
	for (const element of elements) {
		element.x += dx;
		element.y += dy;
	}
	return ids;
}

function addEmbed(ea: Automate, content: Extract<DrawingContent, { kind: 'embed' }>, origin: { x: number; y: number }): string {
	const id = ea.addEmbeddable(origin.x, origin.y, content.size.width, content.size.height, undefined, content.file);
	if (!id) throw new Error('Excalidraw could not embed the part note.');
	return id;
}

function boxOf({ topX, topY, width, height }: { topX: number; topY: number; width: number; height: number }): Rect {
	return { x: topX, y: topY, width, height };
}
