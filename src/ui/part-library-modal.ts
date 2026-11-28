import { App, FuzzyMatch, FuzzySuggestModal, TFile } from 'obsidian';

/** 部品ノートを選ぶ一覧。`parts` は見せたい順に並べて渡す。 */
export class PartLibraryModal extends FuzzySuggestModal<TFile> {
	constructor(
		app: App,
		private readonly parts: readonly TFile[],
		private readonly folder: string,
		private readonly choose: (file: TFile) => void,
		private readonly onClosed: () => void,
	) {
		super(app);
		this.modalEl.addClass('easy-mermaid-library-modal');
		this.setPlaceholder('Insert a Mermaid part');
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

	onChooseItem(file: TFile): void {
		this.choose(file);
	}

	onClose(): void {
		super.onClose();
		this.onClosed();
	}

	private relativePath(file: TFile): string {
		return file.path.slice(this.folder.length + 1);
	}
}
