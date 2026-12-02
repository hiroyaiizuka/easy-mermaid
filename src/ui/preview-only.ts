import { App, Modal, Setting } from 'obsidian';
import { shortReasons } from '../core/ai-answer';
import type { Diagram } from '../core/diagram';
import { PREVIEW_ONLY } from '../core/notices';
import type { OpenModal } from '../parts';
import { MermaidPreview } from '../preview';

/** AI の答えの行き先。どれも呼んだ側（src/answer-actions.ts）がノートとモーダルを扱う。 */
export interface AnswerActions {
	/** GUI で開ける図。いつもの Insert のモーダルで開く（答えのモーダルは閉じられる）。入れる所を失って開けなければ false（知らせるのは答えのモーダル）。 */
	openInGui(diagram: Diagram): boolean;
	/** Preview only の図を、そのまま ```mermaid ブロックとしてカーソル位置に入れる。入れたら true（閉じる）。 */
	insert(source: string): boolean;
	/**
	 * Preview only の図を、名前を聞いて部品ノートにし、カーソル位置に埋め込む。名前のモーダルは `openChild` で答えのモーダルの上に重ねる。
	 * 名前が決まったら `named` を呼ぶ（答えのモーダルを閉じる）。名前を聞くのをやめたら、答えのモーダルに戻る。
	 */
	saveAsPart(source: string, openChild: OpenModal, named: () => void): void;
}

/** モーダルの上に重ねるモーダル（Save as part の名前）。下のモーダルを閉じたら一緒に閉じる。 */
export class ChildModals {
	private child: Modal | null = null;

	readonly open: OpenModal = (create) => {
		this.child?.close();
		const child = create(() => {
			if (this.child === child) this.child = null;
		});
		this.child = child;
		child.open();
	};

	close(): void {
		const child = this.child;
		this.child = null;
		child?.close();
	}
}

/** 理由の一覧（最初の 3 件と、残りの件数）。 */
export function showReasons(el: HTMLElement, reasons: readonly string[]): void {
	el.empty();
	const list = el.createEl('ul');
	for (const reason of shortReasons(reasons)) list.createEl('li', { text: reason });
}

/**
 * GUI で開けない Mermaid の画面（Preview only）：印・理由・Mermaid code・描画と、Cancel／Save as part／Insert。
 * 「Paste diagram from AI」と「Ask Claude Code for a diagram」が、同じモーダルの中身を替えて使う。返す描画は、閉じるときに unload する。
 */
export function renderPreviewOnly(
	app: App, modal: Modal, source: string, reasons: readonly string[], actions: AnswerActions, children: ChildModals,
): MermaidPreview {
	const { contentEl, modalEl } = modal;
	contentEl.empty();
	modalEl.addClass('is-preview-only');
	contentEl.createDiv({ cls: 'easy-mermaid-preview-only', text: PREVIEW_ONLY });
	showReasons(contentEl.createDiv({ cls: 'easy-mermaid-paste-reasons' }), reasons);
	// 理由の行番号は、取り出した Mermaid の行で数える。照らし合わせられるよう、その Mermaid を畳んで見せる。
	const code = contentEl.createEl('details', { cls: 'easy-mermaid-code' });
	code.createEl('summary', { text: 'Mermaid code' });
	code.createEl('pre').createEl('code', { text: source.split('\n').map((line, i) => `${String(i + 1).padStart(3)}  ${line}`).join('\n') });
	const preview = new MermaidPreview(app, contentEl.createDiv({ cls: 'easy-mermaid-preview' }));
	void preview.render(source);
	new Setting(contentEl)
		.addButton((button) => button.setButtonText('Cancel').onClick(() => modal.close()))
		.addButton((button) => button.setButtonText('Save as part').onClick(() => actions.saveAsPart(source, children.open, () => modal.close())))
		.addButton((button) => button.setButtonText('Insert').setCta().onClick(() => {
			if (actions.insert(source)) modal.close();
		}));
	return preview;
}
