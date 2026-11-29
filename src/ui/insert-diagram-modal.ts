import type { EditorView } from '@codemirror/view';
import { App, ButtonComponent, debounce, DropdownComponent, Editor, EditorPosition, Modal, Notice, Setting } from 'obsidian';
import { choiceOptions, type Diagram, type DiagramDefinition, type DiagramNode, type GraphDefinition, type TreeEntry, treeOrder } from '../core/diagram';
import { DIAGRAMS, diagramDefinition } from '../core/diagrams';
import { generateMermaid, toCodeBlock } from '../core/generate';
import { planInsertion } from '../core/insertion';
import { movedAwayMessage } from '../core/insertion-notice';
import { isUntouchedSample, nextNodeNumber, sampleDiagram } from '../core/sample';
import { editorView, type PositionTracker, readNote, trackPosition } from '../editor-structure';
import { MermaidPreview } from '../preview';
import { CLEAR, DiscardConfirmModal, type DiscardPrompt, SWITCH_TYPE } from './discard-confirm-modal';

const PREVIEW_DELAY_MS = 300;
const ROOT_OPTION = '(root)';

/** 既にある ```mermaid ブロックを開き直したとき。`save` は書き直せたら true（モーダルを閉じる）。 */
export interface EditTarget {
	diagram: Diagram;
	save(source: string): boolean;
}

export class InsertDiagramModal extends Modal {
	private readonly cursor: EditorPosition;
	private readonly view: EditorView | null;
	private tracker: PositionTracker | null = null;
	private diagram: Diagram;
	/** 最後に選んだ向き。向きの無い図を挟んでも、次の向きのある図に引き継ぐ。 */
	private preferredDirection: string;
	private nextNodeNumber: number;
	/** 木で最後に触った行。「Add topic」はその子を足す。 */
	private selectedId: string | null = null;
	private typeDropdown!: DropdownComponent;
	/** 図を消すか（種類を替える・Clear）を聞いている間の確認。閉じたらその答えは捨てる。 */
	private discardConfirm: DiscardConfirmModal | null = null;
	private nodesEl!: HTMLElement;
	/** 木の行。選んだ行の印を、行を作り直さずに付け替える。 */
	private readonly nodeRows = new Map<string, HTMLElement>();
	private linksEl!: HTMLElement;
	private preview!: MermaidPreview;
	private insertButton!: ButtonComponent;
	private codeEl!: HTMLElement;
	/** 今の図の Mermaid テキスト。ノードが無ければ空。 */
	private source = '';
	private directionSetting!: Setting;
	private directionDropdown!: DropdownComponent;
	private nodesHeading!: Setting;
	private addNodeButton!: ButtonComponent;
	private clearButton!: ButtonComponent;
	private linksHeading!: Setting;
	private addLinkButton!: ButtonComponent;
	private readonly schedulePreview = debounce(() => this.renderPreview(), PREVIEW_DELAY_MS, true);

	constructor(
		app: App,
		private readonly editor: Editor,
		private readonly defaultDirection: string,
		private readonly onClosed: () => void,
		private readonly edit: EditTarget | null = null,
	) {
		super(app);
		// 選択があれば、選んだ文字は残してその後ろに入れる。
		this.cursor = editor.getCursor('to');
		this.view = editorView(editor);
		this.preferredDirection = edit?.diagram.direction || defaultDirection;
		// 新しく開いたら、空からではなく小さな見本から始める。開き直した図は読み取った中身のまま。
		this.diagram = edit?.diagram ?? sampleDiagram(DIAGRAMS[0], this.preferredDirection);
		// 開き直した図や見本の id（`n1`…）は保ち、足すノードはその続きの番号にする。
		this.nextNodeNumber = nextNodeNumber(this.diagram.nodes);
	}

	private get definition(): DiagramDefinition {
		return diagramDefinition(this.diagram.type);
	}

	/** 辺のある図の定義。木では null。 */
	private get graph(): GraphDefinition | null {
		const { definition } = this;
		return definition.structure === 'graph' ? definition : null;
	}

	open(): void {
		if (this.view) {
			super.open();
			return;
		}
		// 構文木が読めないと、コードブロックや frontmatter の中に入れてしまうかもしれない。開かずに知らせる。
		new Notice('Easy Mermaid cannot read this editor, so it cannot tell where a diagram can go.');
		this.onClosed();
	}

	onOpen(): void {
		const { contentEl } = this;
		if (this.view && !this.edit) this.tracker = trackPosition(this.view, this.cursor);
		this.modalEl.addClass('easy-mermaid-modal');
		this.setTitle(this.edit ? 'Edit Mermaid diagram' : 'Insert Mermaid diagram');

		// 左に入力、右に図。左だけがスクロールし、図とボタンはいつも見えている。
		const layout = contentEl.createDiv({ cls: 'easy-mermaid-layout' });
		const previewColumn = layout.createDiv({ cls: 'easy-mermaid-preview-column' });
		this.preview = new MermaidPreview(this.app, previewColumn.createDiv({ cls: 'easy-mermaid-preview' }));
		// 主役は図。書かれる Mermaid テキストは、図の下に畳んで読むだけにする。
		const code = previewColumn.createEl('details', { cls: 'easy-mermaid-code' });
		code.createEl('summary', { text: 'Mermaid code' });
		this.codeEl = code.createEl('pre').createEl('code');
		const form = layout.createDiv({ cls: 'easy-mermaid-form' });

		new Setting(form).setName('Diagram type').addDropdown((dropdown) => {
			this.typeDropdown = dropdown
				.addOptions(choiceOptions(DIAGRAMS))
				.setValue(this.diagram.type)
				.onChange((type) => this.requestType(type));
		});

		this.directionSetting = new Setting(form).setName('Direction').addDropdown((dropdown) => {
			this.directionDropdown = dropdown.onChange((direction) => {
				this.diagram.direction = direction;
				this.preferredDirection = direction;
				this.changed();
			});
		});

		this.nodesHeading = new Setting(form).setHeading()
			.addButton((button) => {
				this.clearButton = button
					// ツールチップは付けない（Obsidian はツールチップを aria-label にするので、ボタンの名前が「Clear」でなくなる）。
					.setButtonText('Clear')
					.onClick(() => this.requestClear());
			})
			.addButton((button) => {
				this.addNodeButton = button.onClick(() => this.addNode());
			});
		this.nodesEl = form.createDiv({ cls: 'easy-mermaid-nodes' });

		this.linksHeading = new Setting(form).setHeading().addButton((button) => {
			this.addLinkButton = button.onClick(() => this.addLink());
		});
		this.linksEl = form.createDiv({ cls: 'easy-mermaid-links' });
		this.renderDefinition();

		new Setting(layout.createDiv({ cls: 'easy-mermaid-actions' }))
			.addButton((button) => button.setButtonText('Cancel').onClick(() => this.close()))
			.addButton((button) => {
				this.insertButton = button.setButtonText(this.edit ? 'Save' : 'Insert').setCta().onClick(() => this.submit());
			});

		this.refresh();
		// 見本や開き直した図は、待たずに描く。
		this.schedulePreview.run();
	}

	onClose(): void {
		const confirm = this.discardConfirm;
		this.discardConfirm = null;
		confirm?.close();
		this.schedulePreview.cancel();
		this.tracker?.stop();
		this.preview.unload();
		this.contentEl.empty();
		this.onClosed();
	}

	/** 種類を替えると、今の図は新しい種類の見本に置き換わる。失う物があれば先に確かめる。 */
	private requestType(type: string): void {
		this.confirmDiscard(SWITCH_TYPE, (confirmed) => {
			if (confirmed) this.switchType(type);
			else this.typeDropdown.setValue(this.diagram.type);
		});
	}

	/** 新しい種類の見本に替える。向きは引き継ぐ。 */
	private switchType(type: string): void {
		this.diagram = sampleDiagram(diagramDefinition(type), this.preferredDirection);
		this.nextNodeNumber = nextNodeNumber(this.diagram.nodes);
		this.selectedId = null;
		this.renderDefinition();
		this.refresh();
	}

	/** 空から始めたいとき。種類と向きはそのまま、ノードと辺を全部消す。 */
	private requestClear(): void {
		this.confirmDiscard(CLEAR, (confirmed) => {
			if (!confirmed) return;
			this.diagram.nodes = [];
			this.diagram.links = [];
			this.nextNodeNumber = 1;
			this.selectedId = null;
			this.refresh();
			// 押した Clear は押せなくなるので、フォーカスを次に押す物へ移す。
			this.addNodeButton.buttonEl.focus();
		});
	}

	/**
	 * 中身（状態遷移図ではノードの無い `[*] --> [*]` も）を消す前に確かめる。
	 * 空のときと、新しく開いて触っていない見本のときは、失う物が無いので確かめずに進める。
	 * 編集モードの図は、見本と同じ中身でもノートから読んだ物なので確かめる。
	 */
	private confirmDiscard(prompt: DiscardPrompt, decided: (confirmed: boolean) => void): void {
		if (this.isEmpty() || (!this.edit && isUntouchedSample(this.definition, this.diagram))) {
			decided(true);
			return;
		}
		const confirm = new DiscardConfirmModal(this.app, prompt, (confirmed) => {
			if (this.discardConfirm !== confirm) return;
			this.discardConfirm = null;
			decided(confirmed);
		});
		this.discardConfirm = confirm;
		confirm.open();
	}

	private isEmpty(): boolean {
		return this.diagram.nodes.length === 0 && this.diagram.links.length === 0;
	}

	private addNode(): void {
		const number = this.nextNodeNumber++;
		const node: DiagramNode = {
			id: `n${number}`,
			label: `${capitalize(this.definition.terms.node)} ${number}`,
			shape: this.definition.shapes[0].id,
		};
		if (this.definition.structure === 'tree') {
			const { nodes } = this.diagram;
			const parent = nodes.find((n) => n.id === this.selectedId) ?? nodes.find((n) => n.parent === undefined);
			if (parent) node.parent = parent.id;
			else this.selectedId = node.id;
		}
		this.diagram.nodes.push(node);
		this.refresh();
	}

	private addLink(): void {
		const { graph } = this;
		if (!graph) return;
		const [first, second] = this.diagram.nodes;
		if (!first) {
			const { node, link } = graph.terms;
			new Notice(`Add a ${node} before adding a ${link}.`);
			return;
		}
		this.diagram.links.push({
			from: first.id,
			to: (second ?? first).id,
			style: graph.links[0].id,
			label: '',
		});
		this.refresh();
	}

	private refresh(): void {
		this.renderNodes();
		this.renderLinks();
		this.changed();
	}

	private changed(): void {
		this.insertButton.setDisabled(this.diagram.nodes.length === 0);
		this.clearButton.setDisabled(this.isEmpty());
		this.source = this.diagram.nodes.length === 0 ? '' : generateMermaid(this.diagram);
		this.codeEl.setText(this.source);
		if (this.diagram.nodes.length === 0) {
			this.schedulePreview.cancel();
			this.preview.showMessage(`Add a ${this.definition.terms.node} to see a preview.`);
			return;
		}
		this.schedulePreview();
	}

	/** 図の種類で変わる所（向きの選択肢、辺の欄の有無、ノードと辺の呼び名）を描き直す。 */
	private renderDefinition(): void {
		const { directions, terms } = this.definition;
		const { graph } = this;
		this.directionSetting.settingEl.toggle(directions !== undefined);
		this.directionDropdown.selectEl.empty();
		if (directions) this.directionDropdown.addOptions(choiceOptions(directions)).setValue(this.diagram.direction);
		this.nodesHeading.setName(terms.nodes);
		this.addNodeButton.setButtonText(`Add ${terms.node}`);
		this.linksHeading.settingEl.toggle(graph !== null);
		this.linksEl.toggle(graph !== null);
		if (graph) {
			this.linksHeading.setName(graph.terms.links);
			this.addLinkButton.setButtonText(`Add ${graph.terms.link}`);
		}
	}

	private renderNodes(): void {
		this.nodesEl.empty();
		this.nodeRows.clear();
		const tree = this.definition.structure === 'tree';
		const rows = tree ? treeOrder(this.diagram.nodes) : this.diagram.nodes.map((node) => ({ node, depth: 0 }));
		rows.forEach(({ node, depth }, i) => {
			const below = tree ? subtree(rows, i, depth) : [];
			const row = new Setting(this.nodesEl)
				.setClass('easy-mermaid-node')
				.addText((text) => text
					.setPlaceholder('Label')
					.setValue(node.label)
					.onChange((label) => {
						node.label = label;
						this.renameNodeInOptions(node.id, label || node.id);
						this.changed();
					}))
				.addDropdown((dropdown) => dropdown
					.addOptions(choiceOptions(this.definition.shapes))
					.setValue(node.shape)
					.onChange((shape) => {
						node.shape = shape;
						this.changed();
					}));
			if (tree) {
				this.nodeRows.set(node.id, row.settingEl);
				row.setClass('easy-mermaid-topic');
				row.settingEl.setCssProps({ '--easy-mermaid-depth': String(depth) });
				row.settingEl.toggleClass('is-selected', node.id === this.selectedId);
				row.settingEl.addEventListener('focusin', () => this.select(node.id));
				const excluded = new Set([node, ...below]);
				row.addDropdown((dropdown) => this.parentDropdown(dropdown, node, rows.map((r) => r.node).filter((n) => !excluded.has(n))));
			}
			const { node: term } = this.definition.terms;
			row.addExtraButton((button) => button
				.setIcon('trash')
				.setTooltip(below.length > 0 ? `Remove ${term} and the ${below.length} below it` : `Remove ${term}`)
				.onClick(() => {
					const removed = new Set([node, ...below]);
					this.diagram.nodes = this.diagram.nodes.filter((n) => !removed.has(n));
					this.diagram.links = this.diagram.links.filter((l) => l.from !== node.id && l.to !== node.id);
					if (!this.diagram.nodes.some((n) => n.id === this.selectedId)) this.selectedId = null;
					this.refresh();
				}));
		});
	}

	/** 根は親を選べない。ほかは candidates（自分と自分の下の物を除いた話題）から選ぶ。 */
	private parentDropdown(dropdown: DropdownComponent, node: DiagramNode, candidates: readonly DiagramNode[]): void {
		dropdown.selectEl.addClass('easy-mermaid-parent');
		dropdown.selectEl.setAttribute('aria-label', 'Parent');
		if (node.parent === undefined) {
			dropdown.addOption('', ROOT_OPTION).setDisabled(true);
			return;
		}
		dropdown
			.addOptions(choiceOptions(candidates.map((n) => ({ id: n.id, name: n.label || n.id }))))
			.setValue(node.parent)
			.onChange((parent) => {
				node.parent = parent;
				// 同じ親の子は並びの順に出るので、移した話題は新しい親の最後の子にする。
				this.diagram.nodes = [...this.diagram.nodes.filter((n) => n !== node), node];
				this.refresh();
			});
	}

	private select(id: string): void {
		this.selectedId = id;
		for (const [rowId, rowEl] of this.nodeRows) rowEl.toggleClass('is-selected', rowId === id);
	}

	/** 始点・終点・親の選択肢の表示名だけを直す。入力のたびに行を作り直さない。 */
	private renameNodeInOptions(id: string, name: string): void {
		const selects = [...Array.from(this.linksEl.querySelectorAll('select')), ...Array.from(this.nodesEl.querySelectorAll<HTMLSelectElement>('select.easy-mermaid-parent'))];
		for (const select of selects) {
			for (const option of Array.from(select.options)) {
				if (option.value === id) option.textContent = name;
			}
		}
	}

	private renderLinks(): void {
		this.linksEl.empty();
		const { graph } = this;
		if (!graph) return;
		const nodes = this.diagram.nodes.map((n) => ({ id: n.id, name: n.label || n.id }));
		const ends = graph.linkEnds;
		const fromOptions = choiceOptions([...(ends?.from ?? []), ...nodes]);
		const toOptions = choiceOptions([...nodes, ...(ends?.to ?? [])]);
		for (const link of this.diagram.links) {
			new Setting(this.linksEl)
				.setClass('easy-mermaid-link')
				.addDropdown((dropdown) => dropdown
					.then((d) => d.selectEl.addClass('easy-mermaid-link-from'))
					.then((d) => d.selectEl.setAttribute('aria-label', 'From'))
					.addOptions(fromOptions)
					.setValue(link.from)
					.onChange((from) => {
						link.from = from;
						this.changed();
					}))
				.addDropdown((dropdown) => dropdown
					.then((d) => d.selectEl.addClass('easy-mermaid-link-to'))
					.then((d) => d.selectEl.setAttribute('aria-label', 'To'))
					.addOptions(toOptions)
					.setValue(link.to)
					.onChange((to) => {
						link.to = to;
						this.changed();
					}))
				.addDropdown((dropdown) => dropdown
					.then((d) => d.selectEl.addClass('easy-mermaid-link-style'))
					.then((d) => d.selectEl.setAttribute('aria-label', 'Link style'))
					.addOptions(choiceOptions(graph.links))
					.setValue(link.style)
					.onChange((style) => {
						link.style = style;
						this.changed();
					}))
				.addText((text) => text
					.then((t) => t.inputEl.addClass('easy-mermaid-link-label'))
					.setPlaceholder('Label')
					.setValue(link.label)
					.onChange((label) => {
						link.label = label;
						this.changed();
					}))
				.addExtraButton((button) => button
					.then((b) => b.extraSettingsEl.addClass('easy-mermaid-link-remove'))
					.setIcon('trash')
					.setTooltip(`Remove ${graph.terms.link}`)
					.onClick(() => {
						this.diagram.links = this.diagram.links.filter((l) => l !== link);
						this.refresh();
					}));
		}
	}

	private renderPreview(): void {
		void this.preview.render(this.source);
	}

	private submit(): void {
		if (!this.edit) {
			this.insert();
			return;
		}
		if (this.edit.save(this.source)) this.close();
	}

	private insert(): void {
		const { editor, view } = this;
		// 開いている間にノートが変わっていれば、開いたときの位置を今のノートに写してから決める。
		const cursor = this.tracker?.position();
		if (!cursor) {
			new Notice('The note was replaced while this was open, so the place to insert was lost. Nothing was inserted.');
			return;
		}
		const note = view && readNote(view);
		if (!note) {
			new Notice('Easy Mermaid could not read the structure of this note, so nothing was inserted.');
			return;
		}
		const block = toCodeBlock(this.source);
		const insertion = planInsertion(note.lines, cursor, note.structure, block);
		const { from, to, text } = insertion;
		editor.replaceRange(text, from, to);
		editor.setCursor(editor.offsetToPos(editor.posToOffset(from) + text.length));
		const moved = movedAwayMessage(note.lines, cursor, note.structure, insertion, block, 'diagram');
		if (moved) new Notice(moved);
		this.close();
	}
}

/** 深さ優先の並びで、深さ depth の i 番目の下にある物（次に同じ深さ以下が来るまで）。 */
function subtree(rows: readonly TreeEntry[], i: number, depth: number): DiagramNode[] {
	const rest = rows.slice(i + 1);
	const end = rest.findIndex((row) => row.depth <= depth);
	return (end === -1 ? rest : rest.slice(0, end)).map((row) => row.node);
}

/** `participant` → `Participant`。 */
function capitalize(term: string): string {
	return term.charAt(0).toUpperCase() + term.slice(1);
}
