import { App, Editor, Notice, TFile } from 'obsidian';
import { drawingTitle, embedSize, type ExcalidrawPlacement, placedNotices, placementOrder } from './core/excalidraw';
import { firstMermaidSource } from './core/mermaid-block';
import { createDrawingNextTo, type DrawingContent, drawingFiles, findExcalidraw, openDrawing, placeOnDrawing } from './excalidraw';
import { messageOf, type NoteView, type OpenModal, withPartAtCursor } from './parts';
import { type Destination, destinationItems, type PickItem, pickTargetThenKind } from './ui/pick-modal';

/** Excalidraw に送る部品。`mermaid` は置くときに読む、部品の Mermaid テキスト（フェンスの間）。閉じたブロックが無ければ null。 */
interface PartToSend {
	part: TFile;
	mermaid: () => Promise<string | null>;
}

const PLACEMENTS: Record<ExcalidrawPlacement, Omit<PickItem<ExcalidrawPlacement>, 'value'>> = {
	shapes: { title: 'Shapes', note: 'Excalidraw shapes you can edit. A copy: editing the part will not update it' },
	embed: { title: 'Embed', note: 'Stays in sync with the part note' },
};

const KIND_LOOK = { cls: 'easy-mermaid-drawing-kind', placeholder: 'Place it as', empty: 'No matching choice.' };

/** Excalidraw と Extras がそろっていなければ知らせて false。実行のたびと、置く直前に見る。 */
function excalidrawReady(app: App): boolean {
	const found = findExcalidraw(app);
	if (!found.ok) new Notice(found.message);
	return found.ok;
}

/**
 * カーソルの ```mermaid ブロックを Excalidraw に送る。Excalidraw と Extras の有無を先に見る（無ければ切り出しもしない）。
 * 部品でなければ先に切り出してから送る（`withPartAtCursor`。Canvas と同じ）。
 */
export function sendBlockToExcalidraw(app: App, editor: Editor, view: NoteView, setting: string, openModal: OpenModal): void {
	if (!excalidrawReady(app)) return;
	withPartAtCursor(app, editor, view, setting, openModal, 'send-to-excalidraw', {
		title: 'Send Mermaid block to Excalidraw',
		desc: 'The block is first saved as a part note with this name and replaced here with an embed of it. Then you choose a drawing.',
		button: 'Next',
	}, (part, source, note) => {
		sendPartToExcalidraw(app, { part, mermaid: () => Promise.resolve(source) }, note, openModal);
	});
}

/**
 * 部品一覧で選んだ部品を Excalidraw に送る口。図形は部品ノートの最初の ```mermaid ブロックから作る。
 * 「New drawing next to this note」は、一覧を開いたときのノートの隣。
 */
export function libraryPartToExcalidraw(app: App, view: NoteView, openModal: OpenModal): (part: TFile) => void {
	const note = view.file;
	return (part) => {
		if (!excalidrawReady(app)) return;
		sendPartToExcalidraw(app, { part, mermaid: async () => firstMermaidSource(await app.vault.read(part)) }, note, openModal);
	};
}

/**
 * 送り先の図面を選ばせ（開いている物・Vault の図面・ノートの隣の新しい図面）、続けて形（既定を先頭に）を選ばせて置く。
 * `note` は「New drawing next to this note」の置き場。無ければその選択肢は出さない。
 */
function sendPartToExcalidraw(app: App, part: PartToSend, note: TFile | null, openModal: OpenModal): void {
	const found = findExcalidraw(app);
	if (!found.ok) {
		// 名前を聞いている間に止められた。切り出しは済んでいるので、送れなかったことだけを知らせる。
		new Notice(`The part was saved, but it was not sent: ${found.message}`);
		return;
	}
	const { open, others } = drawingFiles(app, found.automate);
	const targets = destinationItems(open, others, note, 'New drawing next to this note', (file) => drawingTitle(file.name));
	const picker = { cls: 'easy-mermaid-drawing-picker', placeholder: `Send ${part.part.basename} to an Excalidraw drawing`, empty: 'No Excalidraw drawings in this vault yet.' };
	const kinds = placementOrder().map((value) => ({ ...PLACEMENTS[value], value }));
	pickTargetThenKind(app, openModal, { look: picker, items: targets }, { look: KIND_LOOK, items: kinds }, (target, placement) => {
		place(app, part, placement, target).catch((error: unknown) => {
			new Notice(`Could not send the part to Excalidraw: ${messageOf(error)}`);
		});
	});
}

async function place(app: App, { part, mermaid }: PartToSend, placement: ExcalidrawPlacement, target: Destination): Promise<void> {
	// 選んでいる間に Excalidraw か Extras が止められていたら、置かずに知らせる。
	const found = findExcalidraw(app);
	if (!found.ok) throw new Error(found.message);
	// 選んでいる間に部品ノート・送り先の図面・隣に置くノートが消えたか動いたら、置かずに知らせる。
	const gone = (file: TFile) => app.vault.getFileByPath(file.path) !== file;
	if (gone(part)) throw new Error(`${part.path} no longer exists.`);
	const anchor = target.kind === 'existing' ? target.file : target.note;
	if (gone(anchor)) throw new Error(`${anchor.path} was moved or deleted while choosing.`);
	// 図形は選んだ時点の部品から作る。埋め込みは部品ノートを指すだけなので、Mermaid テキストは枠の初めの大きさにだけ使う。
	const source = await mermaid();
	let content: DrawingContent;
	if (placement === 'shapes') {
		if (source === null) throw new Error(`${part.path} has no closed \`\`\`mermaid block to convert.`);
		content = { kind: 'shapes', mermaid: source };
	} else {
		content = { kind: 'embed', file: part, size: embedSize(source ?? '') };
	}
	// 新しい図面は、図形に変換できてから作る（`placeOnDrawing` が変換の後に開く）。要素を足す前に失敗したら消す
	// （空の図面だけが残らないように。足した後は `placeOnDrawing` が投げない）。
	const made: { file?: TFile } = {};
	try {
		const { drawing, types } = await placeOnDrawing(found.automate, content, async () => {
			if (target.kind === 'existing') return openDrawing(app, target.file);
			made.file = await createDrawingNextTo(app, found.automate, target.note);
			return openDrawing(app, made.file);
		});
		for (const message of placedNotices(drawing.path, placement, types)) new Notice(message);
	} catch (error) {
		if (made.file && app.vault.getFileByPath(made.file.path) === made.file) await app.fileManager.trashFile(made.file);
		throw error;
	}
}
