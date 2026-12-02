import type { EditorView } from '@codemirror/view';
import { App, Editor, Modal, Notice } from 'obsidian';
import { toCodeBlock } from './core/generate';
import { NO_EDITOR, PLACE_LOST } from './core/notices';
import { editorView, type PositionTracker, trackPosition } from './editor-structure';
import { insertAt } from './insert-block';
import { type NoteView, type OpenModal, saveSourceAsPart } from './parts';
import { InsertDiagramModal } from './ui/insert-diagram-modal';
import type { AnswerActions } from './ui/preview-only';

/**
 * AI の答えを受けるモーダル（Paste と Ask Claude Code）を、カーソルの位置を写しながら開く。
 * 開いている間にノートが変わっても、開いたときのカーソルの位置を写し続ける（Insert のモーダル・Preview only の Insert と Save as part が使う）。
 */
export function withAnswerActions(
	app: App, editor: Editor, view: NoteView, setting: string, defaultDirection: string, openModal: OpenModal,
	create: (actions: AnswerActions, onClosed: () => void) => Modal,
): void {
	const cm = editorView(editor);
	if (!cm) {
		new Notice(NO_EDITOR);
		return;
	}
	const tracker = trackPosition(cm, editor.getCursor('to'));
	openModal((onClosed) => create(answerActions(app, editor, view, cm, tracker, setting, defaultDirection, openModal), () => {
		tracker.stop();
		onClosed();
	}));
}

function answerActions(
	app: App, editor: Editor, view: NoteView, cm: EditorView, tracker: PositionTracker, setting: string, defaultDirection: string,
	openModal: OpenModal,
): AnswerActions {
	return {
		openInGui: (diagram) => {
			// 答えのモーダルを開いたときの位置（その後の編集に合わせて写した物）を、Insert のモーダルの入れる所にする。
			const at = tracker.position();
			if (!at) {
				new Notice(`${PLACE_LOST} Nothing was opened.`);
				return false;
			}
			openModal((onInsertClosed) => new InsertDiagramModal(app, editor, defaultDirection, onInsertClosed, null, { diagram, at }));
			return true;
		},
		// 中身は書き換えない（フェンスは中身より長くする）。
		insert: (source) => insertAt(editor, cm, tracker.position(), toCodeBlock(source), 'diagram'),
		// 名前は答えのモーダルの上に重ねて聞く（やめたら Preview only の画面に戻る）。名前が決まったら、保存の側が入れる所を追い継ぐ。
		saveAsPart: (source, openChild, named) => {
			saveSourceAsPart(app, editor, view, cm, () => tracker.position(), setting, source, openChild, named);
		},
	};
}
