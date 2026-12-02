import { App, Editor, Notice } from 'obsidian';
import { toPartNoteBody } from './core/mermaid-block';
import { editorView, trackPosition } from './editor-structure';
import { insertBlockAt } from './insert-block';
import { type NoteView, type OpenModal, saveSourceAsPart } from './parts';
import { InsertDiagramModal } from './ui/insert-diagram-modal';
import { PasteFromAiModal } from './ui/paste-from-ai-modal';

/**
 * 「Paste diagram from AI」：AI の答えを貼らせ、受け口（src/core/receive.ts）に通す。
 * GUI で開ける図はいつもの Insert のモーダルで開き、開けない Mermaid は Preview only の画面で、そのまま入れるか部品にする。
 * どちらもモーダルを経てノートに入る（ノートに直接は入れない）。
 */
export function pasteFromAi(app: App, editor: Editor, view: NoteView, setting: string, defaultDirection: string, openModal: OpenModal): void {
	const cm = editorView(editor);
	if (!cm) {
		new Notice('Easy Mermaid cannot read this editor, so it cannot tell where a diagram can go.');
		return;
	}
	// 開いている間にノートが変わっても、開いたときのカーソルの位置を写し続ける（Preview only の Insert と Save as part が使う）。
	const tracker = trackPosition(cm, editor.getCursor('to'));
	let handedOver = false;
	openModal((onClosed) => new PasteFromAiModal(app, {
		openInGui: (diagram) => {
			openModal((onInsertClosed) => new InsertDiagramModal(app, editor, defaultDirection, onInsertClosed, null, diagram));
		},
		// 中身は書き換えない。フェンスは、中身の行頭のどのバッククォートの並びより長くする（部品ノートと同じ）。
		insert: (source) => insertBlockAt(editor, cm, tracker.position(), toPartNoteBody(source).trimEnd()),
		saveAsPart: (source) => {
			handedOver = true;
			saveSourceAsPart(app, editor, view, cm, tracker, setting, source, openModal);
		},
	}, () => {
		if (!handedOver) tracker.stop();
		onClosed();
	}));
}
