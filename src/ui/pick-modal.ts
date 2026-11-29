import { App, FuzzyMatch, FuzzySuggestModal } from 'obsidian';

export interface PickItem<T> {
	title: string;
	/** 題の下に小さく出す説明（パスなど）。 */
	note?: string;
	value: T;
}

/** 並べた物から 1 つ選ぶ一覧。送り先の Canvas と、置くノードの形を選ぶのに使う。 */
export class PickModal<T> extends FuzzySuggestModal<PickItem<T>> {
	constructor(
		app: App,
		cls: string,
		placeholder: string,
		private readonly items: readonly PickItem<T>[],
		private readonly choose: (value: T) => void,
		private readonly onClosed: () => void,
	) {
		super(app);
		this.modalEl.addClass(cls);
		this.setPlaceholder(placeholder);
	}

	getItems(): PickItem<T>[] {
		return [...this.items];
	}

	getItemText(item: PickItem<T>): string {
		return item.note ? `${item.title} ${item.note}` : item.title;
	}

	renderSuggestion(match: FuzzyMatch<PickItem<T>>, el: HTMLElement): void {
		el.addClass('mod-complex');
		const content = el.createDiv({ cls: 'suggestion-content' });
		content.createDiv({ cls: 'suggestion-title', text: match.item.title });
		if (match.item.note) content.createDiv({ cls: 'suggestion-note', text: match.item.note });
	}

	onChooseItem(item: PickItem<T>): void {
		this.choose(item.value);
	}

	onClose(): void {
		super.onClose();
		this.onClosed();
	}
}
