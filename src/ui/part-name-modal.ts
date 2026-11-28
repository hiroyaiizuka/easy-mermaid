import { App, Modal, Setting, TextComponent } from 'obsidian';

/** 部品ノートの名前を聞くモーダル。`submit` が文字列を返したら、それを見せて開いたままにする。 */
export class PartNameModal extends Modal {
	private input!: TextComponent;
	private errorEl!: HTMLElement;

	constructor(
		app: App,
		private readonly defaultName: string,
		private readonly submit: (input: string) => string | null,
		private readonly onClosed: () => void,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.modalEl.addClass('easy-mermaid-part-name-modal');
		this.setTitle('Extract Mermaid block to note');

		new Setting(contentEl)
			.setName('Name')
			.setDesc('The part is saved as a note with this name.')
			.addText((text) => {
				this.input = text.setValue(this.defaultName);
				text.inputEl.addEventListener('keydown', (event) => {
					if (event.key === 'Enter' && !event.isComposing) {
						event.preventDefault();
						this.confirm();
					}
				});
			});
		this.errorEl = contentEl.createDiv({ cls: 'easy-mermaid-part-name-error mod-warning' });

		new Setting(contentEl)
			.addButton((button) => button.setButtonText('Cancel').onClick(() => this.close()))
			.addButton((button) => button.setButtonText('Extract').setCta().onClick(() => this.confirm()));

		this.input.inputEl.select();
	}

	onClose(): void {
		this.contentEl.empty();
		this.onClosed();
	}

	private confirm(): void {
		const error = this.submit(this.input.getValue());
		if (error === null) {
			this.close();
			return;
		}
		this.errorEl.setText(error);
		this.input.inputEl.select();
	}
}
