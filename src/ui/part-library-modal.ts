import { App, FuzzyMatch, FuzzySuggestModal, TFile } from 'obsidian';

/**
 * 部品ノートを選ぶ一覧。`parts` は見せたい順に並べて渡す。選ぶ（Enter・クリック）と `choose` を呼ぶ。
 * 閉じたら `onClosed(chosen)`。`chosen` は部品を選んで閉じたか（Obsidian は選んだときも `choose` の前に閉じる）。
 * 呼ぶ側（`insertFromLibrary`）は、選ばずに閉じたらここでカーソルの追跡を止め、選んだら続けて開く行き先の選択が閉じたときに止める。
 * 行き先の選択は `choose` の中で同期で開くので、2 つの間で追跡が残る経路は無い。
 */
export class PartLibraryModal extends FuzzySuggestModal<TFile> {
	private chosen = false;

	constructor(
		app: App,
		private readonly parts: readonly TFile[],
		private readonly folder: string,
		private readonly choose: (file: TFile) => void,
		private readonly onClosed: (chosen: boolean) => void,
	) {
		super(app);
		this.modalEl.addClass('easy-mermaid-library-modal');
		this.setPlaceholder('Choose a Mermaid part');
		this.setInstructions([{ command: '↵', purpose: 'to choose what to do with it' }]);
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

	selectSuggestion(value: FuzzyMatch<TFile>, event: MouseEvent | KeyboardEvent): void {
		this.chosen = true;
		super.selectSuggestion(value, event);
	}

	onChooseItem(file: TFile): void {
		this.choose(file);
	}

	onClose(): void {
		super.onClose();
		this.onClosed(this.chosen);
	}

	private relativePath(file: TFile): string {
		return file.path.slice(this.folder.length + 1);
	}
}
