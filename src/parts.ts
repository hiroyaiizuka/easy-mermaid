import type { EditorView } from '@codemirror/view';
import { App, Editor, MarkdownFileInfo, MarkdownView, Modal, normalizePath, Notice, TFile, TFolder, Vault } from 'obsidian';
import { planEmbedInsertion } from './core/embed';
import { isDrawingName } from './core/excalidraw';
import { movedAwayMessage } from './core/insertion-notice';
import { editorView, type NoteSnapshot, type PositionTracker, readNote, trackPosition } from './editor-structure';
import type { Position } from './core/insertion';
import { type BlockAction, embedReplacement, findMermaidBlock, isSameBlock, type MermaidBlock, missingBlockMessage, toPartNoteBody } from './core/mermaid-block';
import { resolveFolder as resolveFolderIn } from './core/parts-folder';
import { defaultPartName, findTakenName, freePartName, numberedPartName, toPartName } from './core/part-name';
import { PartLibraryModal } from './ui/part-library-modal';
import { type PartNameLabels, PartNameModal } from './ui/part-name-modal';
import { type PickItem, PickModal } from './ui/pick-modal';

/** モーダルを開く口。プラグインを止めたときに閉じられるよう、main.ts が開いているモーダルを覚えておく。 */
export type OpenModal = (create: (onClosed: () => void) => Modal) => void;

/** コマンドを実行したエディタの持ち主。別のノートに切り替わると `file` が変わる。 */
export type NoteView = MarkdownView | MarkdownFileInfo;

/** 切り出すと決めたブロックと、そのとき読んだノート。置き換える直前の確かめ直しに使う。 */
export interface Picked {
	cm: EditorView;
	note: NoteSnapshot;
	block: MermaidBlock;
}

/** カーソルの ```mermaid ブロックと、そのとき読んだノート。見つからなければ理由を知らせて null。 */
export function pickBlockAtCursor(editor: Editor, action: BlockAction): Picked | null {
	const cm = editorView(editor);
	const note = cm && readNote(cm);
	if (!cm || !note) {
		new Notice('Easy Mermaid could not read the structure of this note, so nothing was changed.');
		return null;
	}
	const lookup = findMermaidBlock(note.lines, note.structure, editor.getCursor().line);
	if (!lookup.found) {
		new Notice(missingBlockMessage(lookup.reason, action));
		return null;
	}
	return { cm, note, block: lookup.block };
}

/** カーソルのある ```mermaid ブロックを、名前を聞いて部品ノートに切り出し、元の場所を埋め込みに置き換える。 */
export function extractBlockAtCursor(app: App, editor: Editor, view: NoteView, setting: string, openModal: OpenModal): void {
	const source = view.file;
	if (!source) {
		new Notice('Save the note before extracting a block from it.');
		return;
	}
	const picked = pickBlockAtCursor(editor, 'extract');
	if (picked) askNameAndExtract(app, editor, view, source, picked, resolveFolder(app, setting), openModal);
}

/**
 * 名前を聞いて切り出す。`onExtracted` は、部品ノートを作って元の場所を埋め込みに置き換えられたときだけ呼ぶ。
 * 名前のモーダルを閉じただけのときと、確かめ直しが合わずに部品ノートを消したときは呼ばない。
 */
export function askNameAndExtract(
	app: App, editor: Editor, view: NoteView, source: TFile, picked: Picked, folder: string, openModal: OpenModal,
	onExtracted?: (part: TFile) => void, labels?: PartNameLabels,
): void {
	askPartName(app, folder, picked.block.source, openModal, labels, (name) => {
		extract(app, editor, view, source, picked, folder, name).then((part) => {
			if (part) onExtracted?.(part);
		}, (error: unknown) => {
			new Notice(`Could not extract the block: ${messageOf(error)}`);
		}).catch((error: unknown) => {
			new Notice(`The block was extracted, but the next step failed: ${messageOf(error)}`);
		});
	});
}

/**
 * 部品ノートの名前を聞き、使える名前が決まったら `named` を呼ぶ（切り出しと「Save as part」で同じ決め方）。
 * 既定の名前は図のラベル（読めなければ `Mermaid part N`）で、使われていれば番号を足す。入力された名前が使われていたら、上書きせずに聞き直す。
 * `onClosed` は名前のモーダルが閉じたとき（名前が決まったかどうか）に呼ぶ。
 */
function askPartName(
	app: App, folder: string, source: string, openModal: OpenModal, labels: PartNameLabels | undefined,
	named: (name: string) => void, onClosed?: (submitted: boolean) => void,
): void {
	const label = defaultPartName(source);
	const existingAtOpen = namesIn(app, folder);
	const suggested = label === null ? numberedPartName(existingAtOpen) : freePartName(label, existingAtOpen);
	let submitted = false;
	openModal((onModalClosed) => new PartNameModal(app, suggested, (input) => {
		const existing = namesIn(app, folder);
		const typed = toPartName(input);
		const taken = typed === null ? null : findTakenName(typed, existing);
		if (taken !== null) return `${folder}/${taken} already exists. Choose another name.`;
		submitted = true;
		named(typed ?? numberedPartName(existing));
		return null;
	}, () => {
		onClosed?.(submitted);
		onModalClosed();
	}, labels));
}

/** 部品フォルダ（無ければ作る）に、本文が ```mermaid ブロック 1 つの部品ノートを作る。 */
async function createPartNote(app: App, folder: string, name: string, source: string): Promise<TFile> {
	await ensureFolder(app, folder);
	return app.vault.create(normalizePath(`${folder}/${name}.md`), toPartNoteBody(source));
}

/** 切り出して、置き換えられたら部品ノートを返す。確かめ直しが合わなければ部品ノートを消して null。 */
async function extract(app: App, editor: Editor, view: NoteView, source: TFile, picked: Picked, folder: string, name: string): Promise<TFile | null> {
	const { cm, block } = picked;
	const part = await createPartNote(app, folder, name, block.source);
	// 保存を待つ間にノートが変わったかもしれない。置き換える直前に、今のエディタのテキストと構文木で同期で確かめ直す。
	// エディタの state が同じ物のままなら、構造も同じなので読み直さない（解析の時間切れで、変わっていないノートを断らない）。
	const keepNote = async (why: string) => {
		await app.fileManager.trashFile(part);
		new Notice(`${why} The block was left as it was, and the part note was removed.`);
		return null;
	};
	if (view.file !== source) return keepNote('The note changed while the part was being saved.');
	const note = cm.state === picked.note.state ? picked.note : readNote(cm);
	if (!note) return keepNote('Easy Mermaid could not read the structure of the note again after saving the part.');
	if (!isSameBlock(note.lines, note.structure, block)) return keepNote('The note changed while the part was being saved.');
	const { from, to, text } = embedReplacement(note.lines, block, `!${app.fileManager.generateMarkdownLink(part, source.path)}`);
	editor.replaceRange(text, from, to);
	editor.setCursor(editor.offsetToPos(editor.posToOffset(from) + text.trimEnd().length));
	new Notice(`Saved the block as ${part.path}.`);
	return part;
}

/** 部品一覧で部品を選んだ後の行き先のうち、ノートに入れる以外の物（Canvas・Excalidraw に送る）。 */
export interface LibrarySend {
	title: string;
	note: string;
	send: (part: TFile) => void;
}

type LibraryAction = { kind: 'insert' } | { kind: 'send'; send: (part: TFile) => void };

/**
 * 部品ノートの一覧を出し、選んだ部品で何をするかを続けて選ばせる（2026-11-29 の開発マスター決定。Shift の操作は見つけにくいのでやめた）。
 * 「Insert here」は埋め込みをカーソル位置に独立した段落として入れ、ほかは `sends` の口に渡す。
 */
export function insertFromLibrary(app: App, editor: Editor, view: NoteView, setting: string, openModal: OpenModal, sends: readonly LibrarySend[]): void {
	const folder = resolveFolder(app, setting);
	const source = view.file;
	const sourcePath = source?.path ?? '';
	const cm = editorView(editor);
	if (!cm) {
		new Notice('Easy Mermaid cannot read this editor, so it cannot tell where a part can go.');
		return;
	}
	// 一覧と行き先の選択を開いている間にノートが変わっても、開いたときのカーソルの位置を写し続ける。
	const tracker = trackPosition(cm, editor.getCursor('to'));
	const insert = (part: TFile) => {
		if (view.file !== source) {
			new Notice('The note was switched while the list was open. Nothing was inserted.');
			return;
		}
		if (part === source) {
			new Notice('A part can\'t be embedded in itself.');
			return;
		}
		embedAt(app, editor, cm, tracker.position(), part, sourcePath);
	};
	const actions: PickItem<LibraryAction>[] = [
		{ title: 'Insert here', note: source ? `Embed it at the cursor in ${source.basename}` : 'Embed it at the cursor', value: { kind: 'insert' } },
		...sends.map(({ title, note, send }): PickItem<LibraryAction> => ({ title, note, value: { kind: 'send', send } })),
	];
	openModal((onClosed) => new PartLibraryModal(app, partsIn(app, folder), folder, (part) => {
		const look = { cls: 'easy-mermaid-library-action', placeholder: `What to do with ${part.basename}`, empty: 'No matching choice.' };
		openModal((onActionClosed) => new PickModal<LibraryAction>(app, look, actions, (action) => {
			if (action.kind === 'insert') insert(part);
			else action.send(part);
		}, () => {
			tracker.stop();
			onActionClosed();
		}));
	}, (chosen) => {
		// 部品を選んだときは、行き先の選択を閉じるまで追い続ける。
		if (!chosen) tracker.stop();
		onClosed();
	}));
}

/** 部品の埋め込みを、開いたときのカーソル位置（写した物）に独立した段落として入れる。入れたら true。 */
function embedAt(app: App, editor: Editor, cm: EditorView, cursor: Position | null, part: TFile, sourcePath: string): boolean {
	const note = readNote(cm);
	if (!cursor || !note) {
		new Notice('Easy Mermaid could not read the structure of this note, so nothing was inserted.');
		return false;
	}
	const embed = `!${app.fileManager.generateMarkdownLink(part, sourcePath)}`;
	const { from, to, text } = planEmbedInsertion(note.lines, cursor, note.structure, embed);
	editor.replaceRange(text, from, to);
	editor.setCursor(editor.offsetToPos(editor.posToOffset(from) + text.length));
	const moved = movedAwayMessage(note.lines, cursor, note.structure, { from, to, text }, embed, 'embed');
	if (moved) new Notice(moved);
	return true;
}

export const SAVE_PART_LABELS: PartNameLabels = {
	title: 'Save diagram as part',
	desc: 'The diagram is saved as a note with this name, and embedded at the cursor.',
	button: 'Save',
};

/**
 * Mermaid テキスト（「Paste diagram from AI」の Preview only の図）を、名前を聞いて部品ノートにし、カーソル位置に埋め込む。
 * 中身は書き換えない。`tracker` は呼んだ側が開いたときのカーソルで作った物で、ここで止める。
 * 名前のモーダルを閉じたら何も作らない。部品ノートを作った後に埋め込めなければ、部品ノートは残して知らせる（部品が貯まる側に倒す）。
 */
export function saveSourceAsPart(
	app: App, editor: Editor, view: NoteView, cm: EditorView, tracker: PositionTracker, setting: string, source: string, openModal: OpenModal,
): void {
	const folder = resolveFolder(app, setting);
	const note = view.file;
	askPartName(app, folder, source, openModal, SAVE_PART_LABELS, (name) => {
		createPartNote(app, folder, name, source).then((part) => {
			if (view.file !== note) {
				new Notice(`Saved the diagram as ${part.path}, but the note was switched, so it was not embedded.`);
				return;
			}
			if (embedAt(app, editor, cm, tracker.position(), part, note?.path ?? '')) new Notice(`Saved the diagram as ${part.path}.`);
			else new Notice(`Saved the diagram as ${part.path}. Insert it from the library.`);
		}, (error: unknown) => {
			new Notice(`Could not save the diagram as a part: ${messageOf(error)}`);
		}).catch((error: unknown) => {
			new Notice(`The diagram was saved as a part, but it could not be embedded: ${messageOf(error)}`);
		}).finally(() => tracker.stop());
	}, (submitted) => {
		if (!submitted) tracker.stop();
	});
}

/**
 * カーソルの ```mermaid ブロックを部品として `send` に渡す。ノートが部品フォルダの中なら、そのノートを部品とみなす
 * （2026-11-28 の本人決定。部品の中で切り出し直して入れ子にしない）。部品でなければ、先に切り出し（名前を聞いて部品ノートを作り、
 * 元の場所を埋め込みに置き換える）てから渡す。送り先の選択を閉じても、済んだ切り出しは戻さない（部品が貯まる側に倒す）。
 * `send` の `source` はブロックのフェンスの間の Mermaid テキスト、`note` はブロックのあったノート。
 */
export function withPartAtCursor(
	app: App, editor: Editor, view: NoteView, setting: string, openModal: OpenModal, action: BlockAction, labels: PartNameLabels,
	send: (part: TFile, source: string, note: TFile) => void,
): void {
	const note = view.file;
	if (!note) {
		new Notice('Save the note before sending a block from it.');
		return;
	}
	const picked = pickBlockAtCursor(editor, action);
	if (!picked) return;
	const folder = resolveFolder(app, setting);
	const { source } = picked.block;
	if (note.path.startsWith(`${folder}/`)) {
		send(note, source, note);
		return;
	}
	askNameAndExtract(app, editor, view, note, picked, folder, openModal, (part) => send(part, source, note), labels);
}

/**
 * 部品フォルダ（とその下のフォルダ）の Markdown ノート。新しく直した物から並べる。
 * Excalidraw の図面（frontmatter に `excalidraw-plugin` を持つノート。部品ノートの隣に「New drawing next to this note」で作られる）は部品にしない。
 */
function partsIn(app: App, folder: string): TFile[] {
	const root = app.vault.getAbstractFileByPath(folder);
	if (!(root instanceof TFolder)) return [];
	const parts: TFile[] = [];
	Vault.recurseChildren(root, (file) => {
		if (file instanceof TFile && file.extension === 'md' && !isDrawing(app, file)) parts.push(file);
	});
	return parts.sort((a, b) => b.stat.mtime - a.stat.mtime);
}

/** Excalidraw の図面か。Excalidraw がノートを図面と見分けるのと同じく、frontmatter の `excalidraw-plugin` を見る（名前が `.excalidraw.md` の物も）。 */
function isDrawing(app: App, file: TFile): boolean {
	const frontmatter: unknown = app.metadataCache.getFileCache(file)?.frontmatter;
	// 作った直後は frontmatter がまだ読まれていないことがあるので、Excalidraw の既定の拡張子も見る。
	if (isDrawingName(file.name)) return true;
	return typeof frontmatter === 'object' && frontmatter !== null && 'excalidraw-plugin' in frontmatter;
}

function namesIn(app: App, folder: string): string[] {
	const found = app.vault.getAbstractFileByPath(folder);
	return found instanceof TFolder ? found.children.map((child) => child.name) : [];
}

/** 設定のフォルダを、Vault にあるフォルダの綴りに合わせる（`src/core/parts-folder.ts` の `resolveFolder`）。 */
export function resolveFolder(app: App, folder: string): string {
	return resolveFolderIn(folder, (path) => {
		const parent = path ? app.vault.getAbstractFileByPath(path) : app.vault.getRoot();
		return parent instanceof TFolder ? parent.children.filter((child) => child instanceof TFolder).map((child) => child.name) : [];
	});
}

async function ensureFolder(app: App, folder: string): Promise<void> {
	let path = '';
	for (const segment of folder.split('/')) {
		path = path ? `${path}/${segment}` : segment;
		const found = app.vault.getAbstractFileByPath(path);
		if (found instanceof TFolder) continue;
		if (found) throw new Error(`${path} is a file, not a folder.`);
		await app.vault.createFolder(path);
	}
}

export function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
