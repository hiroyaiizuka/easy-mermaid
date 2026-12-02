import type { EditorView } from '@codemirror/view';
import { Editor, Notice } from 'obsidian';
import type { Position } from './core/insertion';
import { planInsertion } from './core/insertion';
import { movedAwayMessage } from './core/insertion-notice';
import { readNote } from './editor-structure';

/**
 * ```mermaid ブロック（フェンス込みの `block`）を、モーダルを開いたときのカーソル位置（`cursor`。その後の編集に合わせて写した物）に入れる。
 * 入れたら true。入れられなければ理由を知らせて false（ノートは変えない）。Insert のモーダルと「Paste diagram from AI」の Preview only が使う。
 */
export function insertBlockAt(editor: Editor, view: EditorView | null, cursor: Position | null, block: string): boolean {
	if (!cursor) {
		new Notice('The note was replaced while this was open, so the place to insert was lost. Nothing was inserted.');
		return false;
	}
	const note = view && readNote(view);
	if (!note) {
		new Notice('Easy Mermaid could not read the structure of this note, so nothing was inserted.');
		return false;
	}
	const insertion = planInsertion(note.lines, cursor, note.structure, block);
	const { from, to, text } = insertion;
	editor.replaceRange(text, from, to);
	editor.setCursor(editor.offsetToPos(editor.posToOffset(from) + text.length));
	const moved = movedAwayMessage(note.lines, cursor, note.structure, insertion, block, 'diagram');
	if (moved) new Notice(moved);
	return true;
}
