import { nextPosition, type Rect } from './canvas-json';
import { COPY_NOTICE } from './notices';

/**
 * 部品を Excalidraw の図面にどう置くか。
 * - `shapes`：`addMermaid` が作る Excalidraw の図形（写し。部品を直しても変わらない）。8 種のほかは画像 1 枚になる。
 * - `embed`：部品ノートの埋め込み（`addEmbeddable`。部品を直すと、開いている図面の中で描き直される）。
 */
export type ExcalidrawPlacement = 'shapes' | 'embed';

/**
 * 形を選ぶ一覧で先頭に出す物（2026-11-29 の開発マスター決定で仮に図形。オーナーの答え待ち）。
 * 埋め込みに変えるときは、この 1 つと受入条件 2 の期待値を直す。
 */
export const DEFAULT_EXCALIDRAW_PLACEMENT: ExcalidrawPlacement = 'shapes';

/** 形を選ぶ一覧の並び。既定を先頭に。 */
export function placementOrder(preferred: ExcalidrawPlacement = DEFAULT_EXCALIDRAW_PLACEMENT): ExcalidrawPlacement[] {
	return preferred === 'shapes' ? ['shapes', 'embed'] : ['embed', 'shapes'];
}

/** 新しく作る図面の拡張子。Excalidraw は `.excalidraw.md`（Markdown の中に図面を持つ形）を既定にしている。 */
export const DRAWING_EXTENSION = '.excalidraw.md';

/** Excalidraw の図面のファイル名か（`.excalidraw.md`）。大文字と小文字は区別しない。 */
export function isDrawingName(fileName: string): boolean {
	return fileName.toLowerCase().endsWith(DRAWING_EXTENSION);
}

/** 図面のファイル名から、一覧に出す題（`Board.excalidraw.md` → `Board`）。 */
export function drawingTitle(fileName: string): string {
	return fileName.replace(/\.excalidraw(\.md)?$/i, '').replace(/\.md$/i, '');
}

/**
 * 置く物の左上。既存の要素全体を囲む矩形の右隣（`maxX + 40`、上の辺をそろえる）。要素が無ければ原点。
 * Canvas の file ノードと同じ置き方（`nextPosition`）。
 */
export function placementOrigin(existing: Rect | null): { x: number; y: number } {
	return nextPosition(existing ? [existing] : []);
}

/** `placed`（`addMermaid` が作った図形を囲む矩形）を、左上が `origin` に来るよう動かす量。 */
export function shiftTo(placed: Rect, origin: { x: number; y: number }): { dx: number; dy: number } {
	return { dx: origin.x - placed.x, dy: origin.y - placed.y };
}

/** 埋め込みの枠の大きさ。図に合わせて自動では縮まないので、図の種類で初めの形を変える。 */
export const EMBED_SIZE = { width: 460, height: 480 } as const;
/** 横に長い図（左右の向きのフローチャート・ガント・タイムライン）の枠。 */
export const WIDE_EMBED_SIZE = { width: 640, height: 360 } as const;

const WIDE_HEADERS = [/^(?:flowchart|graph)\s+(?:LR|RL)\b/, /^gantt\b/, /^timeline\b/];

/** 部品の Mermaid テキストから、埋め込みの枠の初めの大きさ。 */
export function embedSize(source: string): { width: number; height: number } {
	const header = diagramHeader(source);
	const wide = header !== null && WIDE_HEADERS.some((pattern) => pattern.test(header));
	return { ...(wide ? WIDE_EMBED_SIZE : EMBED_SIZE) };
}

/** Mermaid テキストの 1 行目（frontmatter と `%%` の行を飛ばした、最初の空でない行）。無ければ null。 */
function diagramHeader(source: string): string | null {
	const lines = source.split('\n').map((line) => line.trim());
	let i = 0;
	while (i < lines.length && lines[i] === '') i++;
	if (lines[i] === '---') {
		const end = lines.indexOf('---', i + 1);
		if (end !== -1) i = end + 1;
	}
	return lines.slice(i).find((line) => line !== '' && !line.startsWith('%%')) ?? null;
}

/** 実行するときに見る、Excalidraw まわりの有無。 */
export interface ExcalidrawPresence {
	/** `window.ExcalidrawAutomate` に、使う呼び出しがそろっている。 */
	automate: boolean;
	/** `obsidian-excalidraw-plugin` が読み込まれている。 */
	excalidraw: boolean;
	/** `excalidraw-extras` が読み込まれている（`addMermaid` に要る）。 */
	extras: boolean;
}

/** 足りない物があれば知らせる文。そろっていれば null。インストールも通信もしない。 */
export function missingExcalidrawMessage({ automate, excalidraw, extras }: ExcalidrawPresence): string | null {
	if (excalidraw && !automate) {
		return 'This version of Excalidraw lacks calls Easy Mermaid needs (it is tested with Excalidraw 2.29.4). Update Excalidraw to send a part to it. Nothing was changed.';
	}
	const hasExcalidraw = automate && excalidraw;
	if (hasExcalidraw && extras) return null;
	const missing = hasExcalidraw ? 'Excalidraw Extras' : extras ? 'Excalidraw' : 'Excalidraw and Excalidraw Extras';
	return `Install and enable ${missing} to send a part to Excalidraw. Nothing was changed.`;
}

export const IMAGE_NOTICE = 'This kind of diagram was placed as an image, so editing the part will not update it. To keep it in sync, choose Embed instead.';

/** 置いた後に出す知らせ。図形で置いて画像 1 枚になったら、写しの文の代わりに画像の文。 */
export function placedNotices(drawing: string, placement: ExcalidrawPlacement, placedTypes: readonly string[]): string[] {
	const added = `Added to ${drawing}.`;
	if (placement === 'embed') return [added];
	const isImage = placedTypes.length === 1 && placedTypes[0] === 'image';
	return [added, isImage ? IMAGE_NOTICE : COPY_NOTICE];
}
