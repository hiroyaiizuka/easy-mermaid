import { App, Modal, Notice, Setting, TextAreaComponent } from 'obsidian';
import { COPY_BY_HAND, PROMPT_COPIED } from '../core/notices';

/**
 * clipboard に書けなかったときの逃げ道。依頼文を読み取り専用の欄に出し、「Copy」でもう一度 clipboard に書く。
 * それでも書けなければ欄の文を全部選び、手でコピーしてもらう。
 */
export class AiPromptModal extends Modal {
	private input!: TextAreaComponent;
	private hintEl!: HTMLElement;

	constructor(
		app: App,
		private readonly prompt: string,
		private readonly writeClipboard: (text: string) => Promise<void>,
		private readonly onClosed: () => void,
	) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass('easy-mermaid-prompt-modal');
		this.setTitle('Copy AI prompt');
		const { contentEl } = this;
		contentEl.createEl('p', {
			cls: 'setting-item-description',
			text: 'Easy Mermaid could not write to the clipboard. Copy this prompt by hand and paste it into your AI.',
		});
		this.input = new TextAreaComponent(contentEl).setValue(this.prompt);
		this.input.inputEl.readOnly = true;
		this.input.inputEl.addClass('easy-mermaid-prompt-text');
		this.input.inputEl.setAttribute('aria-label', 'AI prompt');
		this.hintEl = contentEl.createDiv({ cls: 'easy-mermaid-prompt-hint mod-warning' });
		new Setting(contentEl)
			.addButton((button) => button.setButtonText('Cancel').onClick(() => this.close()))
			.addButton((button) => button.setButtonText('Copy').setCta().onClick(() => this.copy()));
	}

	onClose(): void {
		this.contentEl.empty();
		this.onClosed();
	}

	private copy(): void {
		this.writeClipboard(this.prompt).then(() => {
			new Notice(PROMPT_COPIED);
			this.close();
		}, () => {
			this.input.inputEl.focus();
			this.input.inputEl.select();
			this.hintEl.setText(COPY_BY_HAND);
		});
	}
}
