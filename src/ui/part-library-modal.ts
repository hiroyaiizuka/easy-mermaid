import { App, FuzzyMatch, FuzzySuggestModal, TFile } from 'obsidian';

/**
 * 部品ノートを選ぶ一覧。`parts` は見せたい順に並べて渡す。
 * 選ぶ（Enter・クリック）と `choose`、Shift を押しながら選ぶと `send`（Canvas に送る）を呼ぶ。
 */
export class PartLibraryModal extends FuzzySuggestModal<TFile> {
	constructor(
		app: App,
		private readonly parts: readonly TFile[],
		private readonly folder: string,
		private readonly choose: (file: TFile) => void,
		private readonly send: (file: TFile) => void,
		private readonly onClosed: () => void,
	) {
		super(app);
		this.modalEl.addClass('easy-mermaid-library-modal');
		this.setPlaceholder('Insert a Mermaid part');
		this.setInstructions([
			{ command: '↵', purpose: 'to insert here' },
			{ command: 'shift ↵', purpose: 'to send to a canvas' },
		]);
		// 一覧の Enter は修飾キーなしにだけ反応するので、Shift+Enter は自分で受ける。
		this.scope.register(['Shift'], 'Enter', (event) => {
			if (event.isComposing) return;
			this.selectActiveSuggestion(event);
			return false;
		});
		this.emptyStateText = parts.length === 0
			? `No parts in ${folder}/ yet. Extract a Mermaid block to add one.`
			: 'No matching parts.';
	}

	getItems(): TFile[] {
		return [...this.parts];
	}

	getItemText(file: TFile): string {
		return this.relativePath(file);
	}

	renderSuggestion(match: FuzzyMatch<TFile>, el: HTMLElement): void {
		el.addClass('mod-complex');
		const content = el.createDiv({ cls: 'suggestion-content' });
		content.createDiv({ cls: 'suggestion-title', text: match.item.basename });
		content.createDiv({ cls: 'suggestion-note', text: this.relativePath(match.item) });
	}

	onChooseItem(file: TFile, event: MouseEvent | KeyboardEvent): void {
		if (event.shiftKey) this.send(file);
		else this.choose(file);
	}

	onClose(): void {
		super.onClose();
		this.onClosed();
	}

	private relativePath(file: TFile): string {
		return file.path.slice(this.folder.length + 1);
	}
}
