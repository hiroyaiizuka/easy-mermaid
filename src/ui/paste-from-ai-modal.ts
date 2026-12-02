import { App, ButtonComponent, Modal, Platform, Setting, TextAreaComponent } from 'obsidian';
import { extractAnswer, looksLikeAnswer, readAnswer, shortReasons } from '../core/ai-answer';
import type { Diagram } from '../core/diagram';
import { PREVIEW_ONLY } from '../core/notices';
import type { OpenModal } from '../parts';
import { MermaidPreview } from '../preview';

/** 貼った答えの行き先。どれも呼んだ側（src/paste-from-ai.ts）がノートとモーダルを扱う。 */
export interface PasteActions {
	/** GUI で開ける図。いつもの Insert のモーダルで開く（このモーダルは閉じられる）。 */
	openInGui(diagram: Diagram): void;
	/** Preview only の図を、そのまま ```mermaid ブロックとしてカーソル位置に入れる。入れたら true（閉じる）。 */
	insert(source: string): boolean;
	/**
	 * Preview only の図を、名前を聞いて部品ノートにし、カーソル位置に埋め込む。名前のモーダルは `openChild` でこのモーダルの上に重ねる。
	 * 名前が決まったら `named` を呼ぶ（このモーダルを閉じる）。名前を聞くのをやめたら、このモーダルに戻る。
	 */
	saveAsPart(source: string, openChild: OpenModal, named: () => void): void;
}

/**
 * 「Paste diagram from AI」のモーダル。AI の答えを貼る欄と「Open in GUI」。
 * GUI で開けない Mermaid なら、同じモーダルの中で Preview only の画面（印・理由・描画・Insert／Save as part）に替わる。
 * ノートには直接入れない（GUI で開ける図は Insert のモーダルを、開けない図はこの画面を経て入る）。
 */
export class PasteFromAiModal extends Modal {
	private input!: TextAreaComponent;
	private openButton!: ButtonComponent;
	private reasonsEl!: HTMLElement;
	private preview: MermaidPreview | null = null;
	/** このモーダルの上に重ねたモーダル（Save as part の名前）。このモーダルを閉じたら一緒に閉じる。 */
	private child: Modal | null = null;
	private readonly openChild: OpenModal = (create) => {
		this.child?.close();
		const child = create(() => {
			if (this.child === child) this.child = null;
		});
		this.child = child;
		child.open();
	};

	constructor(
		app: App,
		private readonly actions: PasteActions,
		private readonly onClosed: () => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass('easy-mermaid-paste-modal');
		this.setTitle('Paste diagram from AI');
		const { contentEl } = this;
		contentEl.createEl('p', {
			cls: 'setting-item-description',
			text: 'Paste the answer from your AI: a ```mermaid block, Mermaid text, or Diagram JSON. Text around the block is left out.',
		});
		this.input = new TextAreaComponent(contentEl)
			.setPlaceholder('```mermaid\nflowchart TB\n    n1["Start"]\n```')
			.onChange(() => this.update());
		this.input.inputEl.addClass('easy-mermaid-paste-input');
		this.input.inputEl.setAttribute('aria-label', 'Answer from AI');
		this.reasonsEl = contentEl.createDiv({ cls: 'easy-mermaid-paste-reasons mod-warning' });
		new Setting(contentEl)
			.addButton((button) => button.setButtonText('Cancel').onClick(() => this.close()))
			.addButton((button) => {
				this.openButton = button.setButtonText('Open in GUI').setCta().onClick(() => this.openAnswer());
			});
		this.update();
		this.input.inputEl.focus();
		void this.fillFromClipboard();
	}

	onClose(): void {
		const child = this.child;
		this.child = null;
		child?.close();
		this.preview?.unload();
		this.preview = null;
		this.contentEl.empty();
		this.onClosed();
	}

	/**
	 * clipboard の文字が AI の答えらしければ、欄が空のときだけ入れておく。読めなくても（権限が無い・空）空の欄で動く。
	 * 答えらしくない物（パスワードなど）は見せない。モバイルでは読まない（OS が貼り付けの許可を聞くため。利用者が貼る）。
	 */
	private async fillFromClipboard(): Promise<void> {
		if (Platform.isMobile) return;
		let text = '';
		try {
			text = await navigator.clipboard.readText();
		} catch {
			return;
		}
		if (this.preview || this.input.getValue() !== '' || !looksLikeAnswer(text)) return;
		// 欄には、取り出した図だけを入れる（clipboard のほかの文は見せない）。
		this.input.setValue(extractAnswer(text));
		this.input.inputEl.select();
		this.update();
	}

	private update(): void {
		this.openButton.setDisabled(this.input.getValue().trim() === '');
		this.reasonsEl.empty();
	}

	private openAnswer(): void {
		const answer = readAnswer(this.input.getValue());
		switch (answer.kind) {
			case 'empty':
				this.update();
				return;
			case 'gui':
				this.actions.openInGui(answer.diagram);
				return;
			case 'invalid':
				this.showReasons(this.reasonsEl, answer.reasons);
				return;
			case 'previewOnly':
				this.showPreviewOnly(answer.source, answer.problems.map((problem) => problem.message));
		}
	}

	private showReasons(el: HTMLElement, reasons: readonly string[]): void {
		el.empty();
		const list = el.createEl('ul');
		for (const reason of shortReasons(reasons)) list.createEl('li', { text: reason });
	}

	/** GUI で開けない Mermaid：印・理由・描画と、そのまま入れるか部品にするか。 */
	private showPreviewOnly(source: string, reasons: readonly string[]): void {
		const { contentEl } = this;
		contentEl.empty();
		this.modalEl.addClass('is-preview-only');
		contentEl.createDiv({ cls: 'easy-mermaid-preview-only', text: PREVIEW_ONLY });
		this.showReasons(contentEl.createDiv({ cls: 'easy-mermaid-paste-reasons' }), reasons);
		// 理由の行番号は、取り出した Mermaid の行で数える。照らし合わせられるよう、その Mermaid を畳んで見せる。
		const code = contentEl.createEl('details', { cls: 'easy-mermaid-code' });
		code.createEl('summary', { text: 'Mermaid code' });
		code.createEl('pre').createEl('code', { text: source.split('\n').map((line, i) => `${String(i + 1).padStart(3)}  ${line}`).join('\n') });
		this.preview = new MermaidPreview(this.app, contentEl.createDiv({ cls: 'easy-mermaid-preview' }));
		void this.preview.render(source);
		new Setting(contentEl)
			.addButton((button) => button.setButtonText('Cancel').onClick(() => this.close()))
			.addButton((button) => button.setButtonText('Save as part').onClick(() => this.actions.saveAsPart(source, this.openChild, () => this.close())))
			.addButton((button) => button.setButtonText('Insert').setCta().onClick(() => {
				if (this.actions.insert(source)) this.close();
			}));
	}
}
