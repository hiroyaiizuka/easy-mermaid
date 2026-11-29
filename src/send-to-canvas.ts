import { App, Editor, Notice, TFile } from 'obsidian';
import { canvasFiles, createCanvasNextTo, placeOnCanvas } from './canvas';
import type { NodeContent } from './core/canvas-json';
import { toPartNoteBody } from './core/mermaid-block';
import { askNameAndExtract, type NoteView, type OpenModal, pickBlockAtCursor, resolveFolder } from './parts';
import { type PickItem, PickModal } from './ui/pick-modal';

/** Canvas に送る部品。`copy` は text ノードに写す Markdown（```mermaid ブロック）。 */
export interface PartToSend {
	part: TFile;
	copy: () => Promise<string>;
}

type Target = { kind: 'existing'; file: TFile } | { kind: 'new' };
type NodeKind = NodeContent['kind'];

const COPY_NOTICE = 'This is a copy. Editing the part will not update it.';

/**
 * カーソルの ```mermaid ブロックを Canvas に送る。ノートが部品フォルダの中なら、そのノートを部品として送る。
 * 部品でなければ、先に切り出し（名前を聞いて部品ノートを作り、元の場所を埋め込みに置き換える）てから送る。
 * 送り先の選択を閉じても、済んだ切り出しは戻さない（部品が貯まる側に倒す）。
 */
export function sendBlockToCanvas(app: App, editor: Editor, view: NoteView, setting: string, openModal: OpenModal): void {
	const found = pickBlockAtCursor(editor, view, 'send');
	if (!found) return;
	const { source, picked } = found;
	const folder = resolveFolder(app, setting);
	const block = toPartNoteBody(picked.block.source);
	const copy = () => Promise.resolve(block);
	if (source.path.startsWith(`${folder}/`)) {
		sendPartToCanvas(app, { part: source, copy }, source, openModal);
		return;
	}
	askNameAndExtract(app, editor, view, source, picked, folder, openModal, (part) => {
		sendPartToCanvas(app, { part, copy }, source, openModal);
	});
}

/** 部品一覧で Shift を押しながら選んだ部品を Canvas に送る口。写しは部品ノートの中身。 */
export function libraryPartSender(app: App, view: NoteView, openModal: OpenModal): (part: TFile) => void {
	return (part) => sendPartToCanvas(app, { part, copy: () => app.vault.cachedRead(part) }, view.file, openModal);
}

/**
 * 送り先の Canvas を選ばせ（開いている物・Vault の `.canvas`・ノートの隣の新しい Canvas）、
 * 続けてノードの形（既定は file ノード、2 つ目に text ノード）を選ばせて置く。
 * `note` は「New canvas next to this note」の置き場。
 */
export function sendPartToCanvas(app: App, { part, copy }: PartToSend, note: TFile | null, openModal: OpenModal): void {
	const { open, others } = canvasFiles(app);
	const existing = (file: TFile, where: string): PickItem<Target> => ({ title: file.basename, note: where, value: { kind: 'existing', file } });
	const targets: PickItem<Target>[] = [
		...open.map((file) => existing(file, `${file.path} (open)`)),
		...others.map((file) => existing(file, file.path)),
		{ title: 'New canvas next to this note', note: note?.parent && !note.parent.isRoot() ? `${note.parent.path}/` : undefined, value: { kind: 'new' } },
	];
	openModal((onClosed) => new PickModal(app, 'easy-mermaid-canvas-picker', `Send ${part.basename} to a canvas`, targets, (target) => {
		openModal((onKindClosed) => new PickModal<NodeKind>(app, 'easy-mermaid-node-kind', 'Place it as', [
			{ title: 'File node', note: 'Stays in sync with the part note', value: 'file' },
			{ title: 'Text node', note: 'A copy of the Mermaid block', value: 'text' },
		], (kind) => {
			place(app, part, kind === 'file' ? null : copy, target, note).catch((error: unknown) => {
				new Notice(`Could not send the part to a canvas: ${error instanceof Error ? error.message : String(error)}`);
			});
		}, onKindClosed));
	}, onClosed));
}

async function place(app: App, part: TFile, copy: (() => Promise<string>) | null, target: Target, note: TFile | null): Promise<void> {
	// 写しは選んだ時点の部品から作る。新しい Canvas は、中身が用意できてから作る（読めずに空の Canvas だけが残らないように）。
	const content: NodeContent = copy ? { kind: 'text', text: await copy() } : { kind: 'file', file: part.path };
	const canvas = target.kind === 'existing' ? target.file : await createCanvasNextTo(app, note);
	await placeOnCanvas(app, canvas, content);
	new Notice(`Added to ${canvas.path}.`);
	if (content.kind === 'text') new Notice(COPY_NOTICE);
}
