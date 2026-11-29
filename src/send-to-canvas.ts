import { App, Editor, Notice, TFile } from 'obsidian';
import { canvasFiles, createCanvasNextTo, placeOnCanvas } from './canvas';
import type { NodeContent } from './core/canvas-json';
import { isOnlyBlock, toPartNoteBody } from './core/mermaid-block';
import { askNameAndExtract, messageOf, type NoteView, type OpenModal, pickBlockAtCursor, resolveFolder } from './parts';
import { type PickItem, PickModal } from './ui/pick-modal';

/** Canvas に送る部品。`copy` は text ノードに写す Markdown（```mermaid ブロック）。 */
export interface PartToSend {
	part: TFile;
	copy: () => Promise<string>;
}

type Target = { kind: 'existing'; file: TFile } | { kind: 'new'; note: TFile };
type NodeKind = NodeContent['kind'];

const COPY_NOTICE = 'This is a copy. Editing the part will not update it.';

/**
 * カーソルの ```mermaid ブロックを Canvas に送る。ノートが部品フォルダの中なら、そのノートを部品として送る。
 * 部品でなければ、先に切り出し（名前を聞いて部品ノートを作り、元の場所を埋め込みに置き換える）てから送る。
 * 送り先の選択を閉じても、済んだ切り出しは戻さない（部品が貯まる側に倒す）。
 */
export function sendBlockToCanvas(app: App, editor: Editor, view: NoteView, setting: string, openModal: OpenModal): void {
	const source = view.file;
	if (!source) {
		new Notice('Save the note before sending a block from it.');
		return;
	}
	const picked = pickBlockAtCursor(editor, 'send');
	if (!picked) return;
	const folder = resolveFolder(app, setting);
	const block = toPartNoteBody(picked.block.source);
	const copy = () => Promise.resolve(block);
	// 部品フォルダのノートでも、ほかの文やブロックがあれば、カーソルのブロックだけを切り出してから送る（file ノードがノート全体を指さないように）。
	if (source.path.startsWith(`${folder}/`) && isOnlyBlock(picked.note.lines, picked.block)) {
		sendPartToCanvas(app, { part: source, copy }, source, openModal);
		return;
	}
	askNameAndExtract(app, editor, view, source, picked, folder, openModal, (part) => {
		sendPartToCanvas(app, { part, copy }, source, openModal);
	});
}

/** 部品一覧で Shift を押しながら選んだ部品を Canvas に送る口。写しは部品ノートの最初の ```mermaid ブロック。 */
export function libraryPartSender(app: App, view: NoteView, openModal: OpenModal): (part: TFile) => void {
	return (part) => sendPartToCanvas(app, { part, copy: () => firstMermaidBlock(app, part) }, view.file, openModal);
}

/**
 * 部品ノートの最初の ```mermaid ブロック（フェンスを含む）。Obsidian が読んだ節（`sections`）でブロックの行を決める。
 * 節が今の中身と合わない（読み直しが追いついていない）か、ブロックが無ければ、ノートの中身をそのまま写す。
 */
async function firstMermaidBlock(app: App, part: TFile): Promise<string> {
	const text = await app.vault.read(part);
	const lines = text.split('\n');
	const fence = (line: number) => /^(`{3,}|~{3,})/.exec(lines[line] ?? '')?.[1];
	const section = app.metadataCache.getFileCache(part)?.sections?.find(({ type, position }) => type === 'code'
		&& /^(?:`{3,}|~{3,})mermaid(?:\s|$)/.test(lines[position.start.line] ?? ''));
	if (!section) return text;
	const { start, end } = section.position;
	const open = fence(start.line);
	if (end.line <= start.line || !open || !fence(end.line)?.startsWith(open[0] ?? '')) return text;
	return `${lines.slice(start.line, end.line + 1).join('\n')}\n`;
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
	];
	// 隣に置くノートが無ければ、新しい Canvas の選択肢は出さない。
	if (note) targets.push({ title: 'New canvas next to this note', note: note.parent && !note.parent.isRoot() ? `${note.parent.path}/` : undefined, value: { kind: 'new', note } });
	openModal((onClosed) => new PickModal(app, 'easy-mermaid-canvas-picker', `Send ${part.basename} to a canvas`, targets, (target) => {
		openModal((onKindClosed) => new PickModal<NodeKind>(app, 'easy-mermaid-node-kind', 'Place it as', [
			{ title: 'File node', note: 'Stays in sync with the part note', value: 'file' },
			{ title: 'Text node', note: 'A copy of the Mermaid block', value: 'text' },
		], (kind) => {
			place(app, part, kind === 'file' ? null : copy, target).catch((error: unknown) => {
				new Notice(`Could not send the part to a canvas: ${messageOf(error)}`);
			});
		}, onKindClosed));
	}, onClosed));
}

async function place(app: App, part: TFile, copy: (() => Promise<string>) | null, target: Target): Promise<void> {
	// 写しは選んだ時点の部品から作る。新しい Canvas は、中身が用意できてから作る（読めずに空の Canvas だけが残らないように）。
	const content: NodeContent = copy ? { kind: 'text', text: await copy() } : { kind: 'file', file: part.path };
	// 選んでいる間に部品ノートが消えていたら、指す先の無い file ノードを置かない（どちらの道でも同じ）。
	if (content.kind === 'file' && app.vault.getFileByPath(part.path) !== part) throw new Error(`${part.path} no longer exists.`);
	const canvas = target.kind === 'existing' ? target.file : await createCanvasNextTo(app, target.note);
	await placeOnCanvas(app, canvas, content);
	new Notice(`Added to ${canvas.path}.`);
	if (content.kind === 'text') new Notice(COPY_NOTICE);
}
