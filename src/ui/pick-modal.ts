import { App, FuzzyMatch, FuzzySuggestModal, Modal, TFile } from 'obsidian';

export interface PickItem<T> {
	title: string;
	/** 題の下に小さく出す説明（パスなど）。 */
	note?: string;
	value: T;
}

/** 一覧の見た目。`cls` はモーダルに付ける class、`empty` は選べる物が無いときの文。 */
export interface PickLook {
	cls: string;
	placeholder: string;
	empty: string;
}

/** 並べた物から 1 つ選ぶ一覧。送り先の Canvas と、置くノードの形を選ぶのに使う。 */
export class PickModal<T> extends FuzzySuggestModal<PickItem<T>> {
	constructor(
		app: App,
		look: PickLook,
		private readonly items: readonly PickItem<T>[],
		private readonly choose: (value: T) => void,
		private readonly onClosed: () => void,
	) {
		super(app);
		this.modalEl.addClass(look.cls);
		this.setPlaceholder(look.placeholder);
		this.emptyStateText = items.length === 0 ? look.empty : 'No matching items.';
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

/** 1 つの選択の中身。`items` から 1 つ選ばせる。 */
export interface PickStep<T> {
	look: PickLook;
	items: readonly PickItem<T>[];
}

/**
 * 送り先を選ばせ、続けて置く形を選ばせ、両方そろったら `done` を呼ぶ（Canvas と Excalidraw に送るときの 2 段の選択）。
 * どちらかを閉じたら何もしない。`openModal` は main.ts が開いているモーダルを覚えておく口。
 */
export function pickTargetThenKind<Target, Kind>(
	app: App, openModal: (create: (onClosed: () => void) => Modal) => void,
	target: PickStep<Target>, kind: PickStep<Kind>, done: (target: Target, kind: Kind) => void,
): void {
	openModal((onClosed) => new PickModal(app, target.look, target.items, (chosen) => {
		openModal((onKindClosed) => new PickModal(app, kind.look, kind.items, (form) => done(chosen, form), onKindClosed));
	}, onClosed));
}

/** 送り先。既にあるファイルか、ノートの隣に新しく作る物。 */
export type Destination = { kind: 'existing'; file: TFile } | { kind: 'new'; note: TFile };

/**
 * 送り先の一覧の並び：開いている物（`(open)` を添える）、ほかの物、最後に「New … next to this note」（`note` があるときだけ）。
 * Canvas と Excalidraw の図面で同じ形にする。
 */
export function destinationItems(
	open: readonly TFile[], others: readonly TFile[], note: TFile | null, newTitle: string, titleOf: (file: TFile) => string,
): PickItem<Destination>[] {
	const existing = (file: TFile, where: string): PickItem<Destination> => ({ title: titleOf(file), note: where, value: { kind: 'existing', file } });
	const items = [...open.map((file) => existing(file, `${file.path} (open)`)), ...others.map((file) => existing(file, file.path))];
	if (note) items.push({ title: newTitle, note: note.parent && !note.parent.isRoot() ? `${note.parent.path}/` : undefined, value: { kind: 'new', note } });
	return items;
}
