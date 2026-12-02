import type { EditorView } from '@codemirror/view';
import { Editor, Notice } from 'obsidian';
import { planEmbedInsertion } from './core/embed';
import { planInsertion, type Position } from './core/insertion';
import { movedAwayMessage } from './core/insertion-notice';
import { readNote } from './editor-structure';

/** 入れる物：```mermaid ブロック（フェンス込み）か、部品の埋め込み（独立した段落にする）。 */
export type InsertKind = 'diagram' | 'embed';

/**
 * ```mermaid ブロックか埋め込みを、モーダルを開いたときのカーソル位置（`cursor`。その後の編集に合わせて写した物）に入れる。
 * 入れたら true。入れられなければ理由を知らせて false（ノートは変えない）。
 * Insert のモーダル、部品一覧の「Insert here」、「Paste diagram from AI」の Preview only（Insert と Save as part）が使う。
 */
export function insertAt(editor: Editor, view: EditorView | null, cursor: Position | null, text: string, kind: InsertKind): boolean {
	if (!cursor) {
		new Notice('The note was replaced while this was open, so the place to insert was lost. Nothing was inserted.');
		return false;
	}
	const note = view && readNote(view);
	if (!note) {
		new Notice('Easy Mermaid could not read the structure of this note, so nothing was inserted.');
		return false;
	}
	const insertion = (kind === 'embed' ? planEmbedInsertion : planInsertion)(note.lines, cursor, note.structure, text);
	const { from, to, text: inserted } = insertion;
	editor.replaceRange(inserted, from, to);
	editor.setCursor(editor.offsetToPos(editor.posToOffset(from) + inserted.length));
	const moved = movedAwayMessage(note.lines, cursor, note.structure, insertion, text, kind);
	if (moved) new Notice(moved);
	return true;
}
