import { App, Editor, Notice, TFile } from 'obsidian';
import { type CanvasContent, canvasFiles, createCanvasNextTo, placeOnCanvas } from './canvas';
import { firstMermaidBlock, toPartNoteBody } from './core/mermaid-block';
import { messageOf, type NoteView, type OpenModal, withPartAtCursor } from './parts';
import { type PickItem, PickModal } from './ui/pick-modal';

/** Canvas に送る部品。`copy` は text ノードに写す Markdown（```mermaid ブロック）。 */
export interface PartToSend {
	part: TFile;
	copy: () => Promise<string>;
}

type Target = { kind: 'existing'; file: TFile } | { kind: 'new'; note: TFile };
type NodeKind = CanvasContent['kind'];

const COPY_NOTICE = 'This is a copy. Editing the part will not update it.';

/**
 * カーソルの ```mermaid ブロックを Canvas に送る。部品でなければ先に切り出してから送る（`withPartAtCursor`）。
 */
export function sendBlockToCanvas(app: App, editor: Editor, view: NoteView, setting: string, openModal: OpenModal): void {
	withPartAtCursor(app, editor, view, setting, openModal, 'send', {
		title: 'Send Mermaid block to canvas',
		desc: 'The block is first saved as a part note with this name and replaced here with an embed of it. Then you choose a canvas.',
		button: 'Next',
	}, (part, source, note) => {
		const block = toPartNoteBody(source);
		sendPartToCanvas(app, { part, copy: () => Promise.resolve(block) }, note, openModal);
	});
}

/**
 * 部品一覧で選んだ部品を Canvas に送る口。写しは部品ノートの最初の ```mermaid ブロック。
 * 「New canvas next to this note」は、一覧を開いたときのノートの隣（開いている間にタブが別のノートに移っても）。
 */
export function libraryPartSender(app: App, view: NoteView, openModal: OpenModal): (part: TFile) => void {
	const note = view.file;
	const copy = (part: TFile) => async () => {
		const block = firstMermaidBlock(await app.vault.read(part));
		if (block === null) throw new Error(`${part.path} has no closed \`\`\`mermaid block to copy.`);
		return block;
	};
	return (part) => sendPartToCanvas(app, { part, copy: copy(part) }, note, openModal);
}

/**
 * 送り先の Canvas を選ばせ（開いている物・Vault の `.canvas`・ノートの隣の新しい Canvas）、
 * 続けてノードの形（既定は file ノード、2 つ目に text ノード）を選ばせて置く。
 * `note` は「New canvas next to this note」の置き場。無ければその選択肢は出さない。
 */
export function sendPartToCanvas(app: App, { part, copy }: PartToSend, note: TFile | null, openModal: OpenModal): void {
	const { open, others } = canvasFiles(app);
	const existing = (file: TFile, where: string): PickItem<Target> => ({ title: file.basename, note: where, value: { kind: 'existing', file } });
	const targets: PickItem<Target>[] = [
		...open.map((file) => existing(file, `${file.path} (open)`)),
		...others.map((file) => existing(file, file.path)),
	];
	if (note) targets.push({ title: 'New canvas next to this note', note: note.parent && !note.parent.isRoot() ? `${note.parent.path}/` : undefined, value: { kind: 'new', note } });
	const picker = { cls: 'easy-mermaid-canvas-picker', placeholder: `Send ${part.basename} to a canvas`, empty: 'No canvases in this vault yet.' };
	openModal((onClosed) => new PickModal(app, picker, targets, (target) => {
		const kinds = { cls: 'easy-mermaid-node-kind', placeholder: 'Place it as', empty: 'No matching choice.' };
		openModal((onKindClosed) => new PickModal<NodeKind>(app, kinds, [
			{ title: 'File node', note: 'Stays in sync with the part note', value: 'file' },
			{ title: 'Text node', note: 'A copy of the Mermaid block', value: 'text' },
		], (kind) => {
			place(app, { part, copy }, kind, target).catch((error: unknown) => {
				new Notice(`Could not send the part to a canvas: ${messageOf(error)}`);
			});
		}, onKindClosed));
	}, onClosed));
}

async function place(app: App, { part, copy }: PartToSend, kind: NodeKind, target: Target): Promise<void> {
	// 写しは選んだ時点の部品から作る。新しい Canvas は、中身が用意できてから作る（読めずに空の Canvas だけが残らないように）。
	const content: CanvasContent = kind === 'text' ? { kind, text: await copy() } : { kind, file: part };
	// 選んでいる間に部品ノート・送り先の Canvas・隣に置くノートが消えたか動いたら、置かずに知らせる。
	const gone = (file: TFile) => app.vault.getFileByPath(file.path) !== file;
	if (content.kind === 'file' && gone(part)) throw new Error(`${part.path} no longer exists.`);
	const anchor = target.kind === 'existing' ? target.file : target.note;
	if (gone(anchor)) throw new Error(`${anchor.path} was moved or deleted while choosing.`);
	const canvas = target.kind === 'existing' ? target.file : await createCanvasNextTo(app, target.note);
	await placeOnCanvas(app, canvas, content);
	new Notice(`Added to ${canvas.path}.`);
	if (content.kind === 'text') new Notice(COPY_NOTICE);
}
