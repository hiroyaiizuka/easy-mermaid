import { App, ButtonComponent, Modal, Platform, Setting, TextAreaComponent } from 'obsidian';
import { answerToPrefill, readAnswer } from '../core/ai-answer';
import { PLACE_LOST } from '../core/notices';
import { MermaidPreview } from '../preview';
import { type AnswerActions, ChildModals, renderPreviewOnly, showReasons } from './preview-only';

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
	private readonly children = new ChildModals();

	constructor(
		app: App,
		private readonly actions: AnswerActions,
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
		this.children.close();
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
		const answer = answerToPrefill(text);
		if (this.preview || this.input.getValue() !== '' || answer === null) return;
		this.input.setValue(answer);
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
				// 開いている間にノートが差し替わって入れる所を失ったら、貼った答えを残したまま理由を出す。
				if (!this.actions.openInGui(answer.diagram)) showReasons(this.reasonsEl, [`${PLACE_LOST} Nothing was opened.`]);
				return;
			case 'invalid':
				showReasons(this.reasonsEl, answer.reasons);
				return;
			case 'previewOnly':
				this.preview = renderPreviewOnly(this.app, this, answer.source, answer.problems.map((problem) => problem.message), this.actions, this.children);
		}
	}
}
