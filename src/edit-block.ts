import { App, Editor, MarkdownFileInfo, MarkdownView, Notice } from 'obsidian';
import { generateMermaid } from './core/generate';
import { blockReplacement, findMermaidBlock, isSameBlock, missingBlockMessage } from './core/mermaid-block';
import { parseMermaid } from './core/parse';
import { editorView, readNote, trackPosition } from './editor-structure';
import type { OpenModal } from './parts';
import { InsertDiagramModal } from './ui/insert-diagram-modal';

const NOT_MADE_BY_GUI = 'This Mermaid block was not made by the GUI (or was edited by hand), so it can\'t be opened here. Nothing was changed.';

/**
 * カーソルのある ```mermaid ブロックを GUI のモーダルで開き直し、「Save」でブロックを丸ごと書き直す。
 * 開けるのは、このプラグインの GUI が作ったまま（読み取り parse.ts が戻せる）のブロックだけ。
 */
export function editBlockAtCursor(app: App, editor: Editor, view: MarkdownView | MarkdownFileInfo, defaultDirection: string, openModal: OpenModal): void {
	const file = view.file;
	const cm = editorView(editor);
	const opened = cm && readNote(cm);
	if (!cm || !opened) {
		new Notice('Easy Mermaid could not read the structure of this note, so nothing was changed.');
		return;
	}
	const lookup = findMermaidBlock(opened.lines, opened.structure, editor.getCursor().line);
	if (!lookup.found) {
		new Notice(missingBlockMessage(lookup.reason, 'edit'));
		return;
	}
	const { block } = lookup;
	const diagram = parseMermaid(block.source);
	if (!diagram) {
		new Notice(NOT_MADE_BY_GUI);
		return;
	}
	const original = generateMermaid(diagram);
	// 開いている間に、ブロックの上の行が増えたり減ったりしても追えるよう、開くフェンスの行末を写し続ける（行頭だと、直前に入った行の側に残る）。
	const fence = trackPosition(cm, { line: block.start, ch: (block.lines[0] ?? '').length });
	// 追跡を入れると state は替わるが、文書も設定も開いたときのまま。この state のままなら、構造も読み直さない（解析の時間切れで、変わっていないノートを断らない）。
	const tracked = cm.state;
	// 書き直す直前に、今のエディタのテキストと構文木で、同じブロックがまだあるかを同期で確かめ直す。
	// 合わなければ書き直さず、モーダルは開いたままにする（組んだ図を失わない。Cancel で閉じる）。
	const save = (source: string): boolean => {
		// 何も変えずに保存したら、ノートに触らない（`~~~` のフェンスや空行も、取り消しの履歴もそのまま）。
		if (source === original) return true;
		if (view.file !== file) {
			new Notice('The note was switched while the diagram was open. Nothing was saved.');
			return false;
		}
		const note = cm.state === tracked ? opened : readNote(cm);
		if (!note) {
			new Notice('Easy Mermaid could not read the structure of this note, so nothing was saved. Try again.');
			return false;
		}
		// 開くフェンスの行末に居続けていなければ、フェンスの行ごと消された（写した位置は消された所の頭に寄り、隣の同じ形のブロックを指しうる）。
		const at = fence.position();
		const kept = at !== null && at.ch === (block.lines[0] ?? '').length;
		const now = kept ? { ...block, start: at.line, end: at.line + block.end - block.start } : null;
		if (!now || !isSameBlock(note.lines, note.structure, now)) {
			new Notice('The Mermaid block changed while it was open here, so it was left as it was. Nothing was saved.');
			return false;
		}
		const { from, to, text } = blockReplacement(now, source);
		// カーソルがブロックの中にあれば、書き直した後も同じ行に戻す。閉じるフェンスにあれば新しい閉じるフェンスに、行が減って本文からはみ出せば本文の最後の行にする。
		const cursor = editor.getCursor();
		editor.replaceRange(text, from, to);
		const close = from.line + text.split('\n').length - 1;
		if (cursor.line >= from.line && cursor.line <= now.end) {
			editor.setCursor({ line: cursor.line === now.end ? close : Math.min(cursor.line, close - 1), ch: cursor.ch });
		}
		return true;
	};
	openModal((onClosed) => new InsertDiagramModal(app, editor, defaultDirection, () => {
		fence.stop();
		onClosed();
	}, { diagram, save }));
}
