import { App, Editor } from 'obsidian';
import { withAnswerActions } from './answer-actions';
import type { NoteView, OpenModal } from './parts';
import { PasteFromAiModal } from './ui/paste-from-ai-modal';

/**
 * 「Paste diagram from AI」：AI の答えを貼らせ、受け口（src/core/receive.ts）に通す。
 * GUI で開ける図はいつもの Insert のモーダルで開き、開けない Mermaid は Preview only の画面で、そのまま入れるか部品にする。
 * どちらもモーダルを経てノートに入る（ノートに直接は入れない）。
 */
export function pasteFromAi(app: App, editor: Editor, view: NoteView, setting: string, defaultDirection: string, openModal: OpenModal): void {
	withAnswerActions(app, editor, view, setting, defaultDirection, openModal, (actions, onClosed) => new PasteFromAiModal(app, actions, onClosed));
}
