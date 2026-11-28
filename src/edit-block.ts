import { App, Editor, MarkdownFileInfo, MarkdownView, Notice } from 'obsidian';
import { toCodeBlock } from './core/generate';
import { blockReplacement, findMermaidBlock, isSameBlock, missingBlockMessage } from './core/mermaid-block';
import { parseMermaid } from './core/parse';
import { editorView, readNote } from './editor-structure';
import type { OpenModal } from './parts';
import { InsertDiagramModal } from './ui/insert-diagram-modal';

export const NOT_MADE_BY_GUI = 'This Mermaid block was not made by the GUI (or was edited by hand), so it can\'t be opened here. Nothing was changed.';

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
	// 開いている間にノートが変わったかもしれない。書き直す直前に、今のエディタのテキストと構文木で同期で確かめ直す。
	// 合わなければ書き直さず、モーダルは開いたままにする（組んだ図を失わない。Cancel で閉じる）。
	const save = (source: string): boolean => {
		const note = cm.state === opened.state ? opened : readNote(cm);
		if (view.file !== file || !note || !isSameBlock(note.lines, note.structure, block)) {
			new Notice('The Mermaid block changed while it was open here, so it was left as it was. Nothing was saved.');
			return false;
		}
		const { from, to, text } = blockReplacement(note.lines, block, toCodeBlock(source));
		// 何も変えずに保存したら、ノートに触らない（取り消しの履歴にも残さない）。
		if (text !== block.lines.join('\n')) editor.replaceRange(text, from, to);
		return true;
	};
	openModal((onClosed) => new InsertDiagramModal(app, editor, defaultDirection, onClosed, { diagram, save }));
}
