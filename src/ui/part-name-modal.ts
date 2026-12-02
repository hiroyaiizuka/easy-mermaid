import { App, Modal, Setting, TextComponent } from 'obsidian';

/** モーダルの題・説明・確定のボタン。呼んだコマンドに合わせて替える。 */
export interface PartNameLabels {
	title: string;
	desc: string;
	button: string;
}

export const EXTRACT_LABELS: PartNameLabels = {
	title: 'Extract Mermaid block to note',
	desc: 'The part is saved as a note with this name.',
	button: 'Extract',
};

/** 「Paste diagram from AI」の Preview only の図を部品にするとき。 */
export const SAVE_PART_LABELS: PartNameLabels = {
	title: 'Save diagram as part',
	desc: 'The diagram is saved as a note with this name, and embedded at the cursor.',
	button: 'Save',
};

/** 部品ノートの名前を聞くモーダル。`submit` が文字列を返したら、それを見せて開いたままにする。 */
export class PartNameModal extends Modal {
	private input!: TextComponent;
	private errorEl!: HTMLElement;

	constructor(
		app: App,
		private readonly defaultName: string,
		private readonly submit: (input: string) => string | null,
		private readonly onClosed: () => void,
		private readonly labels: PartNameLabels = EXTRACT_LABELS,
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		this.modalEl.addClass('easy-mermaid-part-name-modal');
		this.setTitle(this.labels.title);

		new Setting(contentEl)
			.setName('Name')
			.setDesc(this.labels.desc)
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
			.addButton((button) => button.setButtonText(this.labels.button).setCta().onClick(() => this.confirm()));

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
