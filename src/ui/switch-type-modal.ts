import { App, Modal, Setting } from 'obsidian';

/**
 * 図の種類を替えると中身が消えるので、替える前に確かめる。モーダルを重ねて、答えるまで後ろの図を触らせない。
 * ブラウザのダイアログ（`window.confirm`）は Obsidian と E2E の操作を止めるので使わない。
 * 「Switch」以外の閉じ方（Keep editing・Esc・×）は、どれも替えない。
 */
export class SwitchTypeModal extends Modal {
	private switched = false;

	constructor(app: App, private readonly onDecided: (switched: boolean) => void) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass('easy-mermaid-switch-confirm');
		this.setTitle('Switch diagram type?');
		this.contentEl.createEl('p', { text: 'Switching the diagram type clears the current diagram.' });
		new Setting(this.contentEl)
			.addButton((button) => button.setButtonText('Keep editing').setCta().onClick(() => this.close()))
			.addButton((button) => button.setButtonText('Switch').setDestructive().onClick(() => {
				this.switched = true;
				this.close();
			}));
	}

	onClose(): void {
		this.contentEl.empty();
		this.onDecided(this.switched);
	}
}
