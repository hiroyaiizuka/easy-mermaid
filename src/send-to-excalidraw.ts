import { App, Editor, Notice, TFile } from 'obsidian';
import { drawingTitle, embedSize, type ExcalidrawPlacement, placedNotices, placementOrder } from './core/excalidraw';
import { firstMermaidSource } from './core/mermaid-block';
import { type Automate, createDrawingNextTo, type DrawingContent, drawingFiles, findExcalidraw, openDrawing, placeOnDrawing } from './excalidraw';
import { messageOf, type NoteView, type OpenModal, withPartAtCursor } from './parts';
import { type PickItem, PickModal } from './ui/pick-modal';

/** Excalidraw に送る部品。`mermaid` は置くときに読む、部品の Mermaid テキスト（フェンスの間）。 */
interface PartToSend {
	part: TFile;
	mermaid: () => Promise<string>;
}

type Target = { kind: 'existing'; file: TFile } | { kind: 'new'; note: TFile };

const PLACEMENTS: Record<ExcalidrawPlacement, Omit<PickItem<ExcalidrawPlacement>, 'value'>> = {
	shapes: { title: 'Shapes', note: 'Excalidraw shapes you can edit. A copy: editing the part will not update it' },
	embed: { title: 'Embed', note: 'Stays in sync with the part note' },
};

/**
 * カーソルの ```mermaid ブロックを Excalidraw に送る。Excalidraw と Extras の有無を先に見る（無ければ切り出しもしない）。
 * 部品でなければ先に切り出してから送る（`withPartAtCursor`。Canvas と同じ）。
 */
export function sendBlockToExcalidraw(app: App, editor: Editor, view: NoteView, setting: string, openModal: OpenModal): void {
	const found = findExcalidraw(app);
	if (!found.ok) {
		new Notice(found.message);
		return;
	}
	withPartAtCursor(app, editor, view, setting, openModal, 'send-to-excalidraw', {
		title: 'Send Mermaid block to Excalidraw',
		desc: 'The block is first saved as a part note with this name and replaced here with an embed of it. Then you choose a drawing.',
		button: 'Next',
	}, (part, source, note) => {
		sendPartToExcalidraw(app, found.automate, { part, mermaid: () => Promise.resolve(source) }, note, openModal);
	});
}

/**
 * 部品一覧で選んだ部品を Excalidraw に送る口。図形は部品ノートの最初の ```mermaid ブロックから作る。
 * 「New drawing next to this note」は、一覧を開いたときのノートの隣。
 */
export function libraryPartToExcalidraw(app: App, view: NoteView, openModal: OpenModal): (part: TFile) => void {
	const note = view.file;
	return (part) => {
		const found = findExcalidraw(app);
		if (!found.ok) {
			new Notice(found.message);
			return;
		}
		const mermaid = async () => {
			const source = firstMermaidSource(await app.vault.read(part));
			if (source === null) throw new Error(`${part.path} has no closed \`\`\`mermaid block to convert.`);
			return source;
		};
		sendPartToExcalidraw(app, found.automate, { part, mermaid }, note, openModal);
	};
}

/**
 * 送り先の図面を選ばせ（開いている物・Vault の図面・ノートの隣の新しい図面）、続けて形（既定を先頭に）を選ばせて置く。
 * `note` は「New drawing next to this note」の置き場。無ければその選択肢は出さない。
 */
function sendPartToExcalidraw(app: App, automate: Automate, part: PartToSend, note: TFile | null, openModal: OpenModal): void {
	const { open, others } = drawingFiles(app, automate);
	const existing = (file: TFile, where: string): PickItem<Target> => ({ title: drawingTitle(file.name), note: where, value: { kind: 'existing', file } });
	const targets: PickItem<Target>[] = [
		...open.map((file) => existing(file, `${file.path} (open)`)),
		...others.map((file) => existing(file, file.path)),
	];
	if (note) targets.push({ title: 'New drawing next to this note', note: note.parent && !note.parent.isRoot() ? `${note.parent.path}/` : undefined, value: { kind: 'new', note } });
	const picker = { cls: 'easy-mermaid-drawing-picker', placeholder: `Send ${part.part.basename} to an Excalidraw drawing`, empty: 'No Excalidraw drawings in this vault yet.' };
	openModal((onClosed) => new PickModal(app, picker, targets, (target) => {
		const kinds = { cls: 'easy-mermaid-drawing-kind', placeholder: 'Place it as', empty: 'No matching choice.' };
		const choices = placementOrder().map((value) => ({ ...PLACEMENTS[value], value }));
		openModal((onKindClosed) => new PickModal(app, kinds, choices, (placement) => {
			place(app, automate, part, placement, target).catch((error: unknown) => {
				new Notice(`Could not send the part to Excalidraw: ${messageOf(error)}`);
			});
		}, onKindClosed));
	}, onClosed));
}

async function place(app: App, automate: Automate, { part, mermaid }: PartToSend, placement: ExcalidrawPlacement, target: Target): Promise<void> {
	// 図形は選んだ時点の部品から作る（埋め込みの枠の大きさも、その図の種類で決める）。
	// 新しい図面は、中身が用意できてから作る（読めずに空の図面だけが残らないように）。
	const source = await mermaid();
	const content: DrawingContent = placement === 'shapes'
		? { kind: 'shapes', mermaid: source }
		: { kind: 'embed', file: part, size: embedSize(source) };
	// 選んでいる間に部品ノート・送り先の図面・隣に置くノートが消えたか動いたら、置かずに知らせる。
	const gone = (file: TFile) => app.vault.getFileByPath(file.path) !== file;
	if (gone(part)) throw new Error(`${part.path} no longer exists.`);
	const anchor = target.kind === 'existing' ? target.file : target.note;
	if (gone(anchor)) throw new Error(`${anchor.path} was moved or deleted while choosing.`);
	const drawing = target.kind === 'existing' ? target.file : await createDrawingNextTo(app, automate, target.note);
	const view = await openDrawing(app, drawing);
	const types = await placeOnDrawing(automate, view, content);
	for (const message of placedNotices(drawing.path, placement, types)) new Notice(message);
}
