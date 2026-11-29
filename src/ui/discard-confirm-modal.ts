import { App, Modal, Setting } from 'obsidian';

/** 何を失うかの言葉。`action` は消す側のボタンの文字。 */
export interface DiscardPrompt {
	readonly title: string;
	readonly message: string;
	readonly action: string;
}

export const SWITCH_TYPE: DiscardPrompt = {
	title: 'Switch diagram type?',
	message: 'Switching the diagram type replaces the current diagram with a sample of the new type.',
	action: 'Switch',
};

export const CLEAR: DiscardPrompt = {
	title: 'Clear the diagram?',
	message: 'Clearing removes every node and link from the current diagram.',
	action: 'Clear',
};

/**
 * 組んだ図を失う操作（種類を替える・Clear）の前に確かめる。モーダルを重ねて、答えるまで後ろの図を触らせない。
 * ブラウザのダイアログ（`window.confirm`）は Obsidian と E2E の操作を止めるので使わない。
 * 消す側のボタン以外の閉じ方（Keep editing・Esc・×）は、どれも消さない。
 */
export class DiscardConfirmModal extends Modal {
	private confirmed = false;

	constructor(app: App, private readonly prompt: DiscardPrompt, private readonly onDecided: (confirmed: boolean) => void) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass('easy-mermaid-discard-confirm');
		this.setTitle(this.prompt.title);
		this.contentEl.createEl('p', { text: this.prompt.message });
		new Setting(this.contentEl)
			.addButton((button) => button.setButtonText('Keep editing').setCta().onClick(() => this.close()))
			.addButton((button) => button.setButtonText(this.prompt.action).setDestructive().onClick(() => {
				this.confirmed = true;
				this.close();
			}));
	}

	onClose(): void {
		this.contentEl.empty();
		this.onDecided(this.confirmed);
	}
}
