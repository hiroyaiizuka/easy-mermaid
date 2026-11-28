import type { EditorView } from '@codemirror/view';
import { App, ButtonComponent, debounce, DropdownComponent, Editor, EditorPosition, Modal, Notice, Setting } from 'obsidian';
import { choiceOptions, type Diagram, type DiagramDefinition, type DiagramNode, type GraphDefinition, pickDirection, treeOrder } from '../core/diagram';
import { DIAGRAMS, diagramDefinition } from '../core/diagrams';
import { generateMermaid, toCodeBlock } from '../core/generate';
import { planInsertion } from '../core/insertion';
import { editorView, type PositionTracker, readNote, trackPosition } from '../editor-structure';
import { MermaidPreview } from '../preview';

const PREVIEW_DELAY_MS = 300;
const ROOT_OPTION = '(root)';

export class InsertDiagramModal extends Modal {
	private readonly cursor: EditorPosition;
	private readonly view: EditorView | null;
	private tracker: PositionTracker | null = null;
	private diagram: Diagram;
	/** 最後に選んだ向き。向きの無い図を挟んでも、次の向きのある図に引き継ぐ。 */
	private preferredDirection: string;
	private nextNodeNumber = 1;
	/** 木で最後に触った行。「Add topic」はその子を足す。 */
	private selectedId: string | null = null;
	/** 中身があるときに選ばれた、まだ確かめていない図の種類。 */
	private pendingType: string | null = null;
	private typeDropdown!: DropdownComponent;
	private switchConfirm!: Setting;
	private nodesEl!: HTMLElement;
	private linksEl!: HTMLElement;
	private preview!: MermaidPreview;
	private insertButton!: ButtonComponent;
	private directionSetting!: Setting;
	private directionDropdown!: DropdownComponent;
	private nodesHeading!: Setting;
	private addNodeButton!: ButtonComponent;
	private linksHeading!: Setting;
	private addLinkButton!: ButtonComponent;
	private readonly schedulePreview = debounce(() => this.renderPreview(), PREVIEW_DELAY_MS, true);

	constructor(
		app: App,
		private readonly editor: Editor,
		private readonly defaultDirection: string,
		private readonly onClosed: () => void,
	) {
		super(app);
		// 選択があれば、選んだ文字は残してその後ろに入れる。
		this.cursor = editor.getCursor('to');
		this.view = editorView(editor);
		this.preferredDirection = defaultDirection;
		this.diagram = this.emptyDiagram(DIAGRAMS[0]);
	}

	private emptyDiagram(definition: DiagramDefinition): Diagram {
		return { type: definition.id, direction: pickDirection(definition, this.preferredDirection), nodes: [], links: [] };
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
		if (this.view) this.tracker = trackPosition(this.view, this.cursor);
		this.modalEl.addClass('easy-mermaid-modal');
		this.setTitle('Insert Mermaid diagram');

		// 左に入力、右に図。左だけがスクロールし、図とボタンはいつも見えている。
		const layout = contentEl.createDiv({ cls: 'easy-mermaid-layout' });
		this.preview = new MermaidPreview(this.app, layout.createDiv({ cls: 'easy-mermaid-preview' }));
		const form = layout.createDiv({ cls: 'easy-mermaid-form' });

		new Setting(form).setName('Diagram type').addDropdown((dropdown) => {
			this.typeDropdown = dropdown
				.addOptions(choiceOptions(DIAGRAMS))
				.setValue(this.diagram.type)
				.onChange((type) => this.requestType(type));
		});
		// 種類を替えると中身が消えるので、中身があるときはモーダルの中で確かめる（ブラウザのダイアログは操作を止める）。
		this.switchConfirm = new Setting(form)
			.setClass('easy-mermaid-switch-confirm')
			.setDesc('Switching the diagram type clears the current diagram.')
			.addButton((button) => button.setButtonText('Keep editing').onClick(() => this.keepType()))
			.addButton((button) => button.setButtonText('Switch').setDestructive().onClick(() => {
				if (this.pendingType) this.switchType(this.pendingType);
			}));
		this.switchConfirm.settingEl.hide();

		this.directionSetting = new Setting(form).setName('Direction').addDropdown((dropdown) => {
			this.directionDropdown = dropdown.onChange((direction) => {
				this.diagram.direction = direction;
				this.preferredDirection = direction;
				this.changed();
			});
		});

		this.nodesHeading = new Setting(form).setHeading().addButton((button) => {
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
				this.insertButton = button.setButtonText('Insert').setCta().onClick(() => this.insert());
			});

		this.refresh();
	}

	onClose(): void {
		this.schedulePreview.cancel();
		this.tracker?.stop();
		this.preview.unload();
		this.contentEl.empty();
		this.onClosed();
	}

	private requestType(type: string): void {
		if (type === this.diagram.type) {
			this.keepType();
		} else if (this.diagram.nodes.length === 0) {
			this.switchType(type);
		} else {
			this.pendingType = type;
			this.switchConfirm.settingEl.show();
		}
	}

	private keepType(): void {
		this.pendingType = null;
		this.switchConfirm.settingEl.hide();
		this.typeDropdown.setValue(this.diagram.type);
	}

	private switchType(type: string): void {
		this.pendingType = null;
		this.switchConfirm.settingEl.hide();
		this.diagram = this.emptyDiagram(diagramDefinition(type));
		this.nextNodeNumber = 1;
		this.selectedId = null;
		this.renderDefinition();
		this.refresh();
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
		const tree = this.definition.structure === 'tree';
		const rows = tree ? treeOrder(this.diagram.nodes) : this.diagram.nodes.map((node) => ({ node, depth: 0 }));
		for (const { node, depth } of rows) {
			const below = tree ? this.descendants(node) : [];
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
				row.settingEl.setCssProps({ '--easy-mermaid-depth': String(depth) });
				row.settingEl.toggleClass('is-selected', node.id === this.selectedId);
				row.settingEl.addEventListener('focusin', () => this.select(node.id));
				row.addDropdown((dropdown) => this.parentDropdown(dropdown, node, below));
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
		}
	}

	/** 根は親を選べない。ほかは、自分と自分の下の物を除いた話題から選ぶ。 */
	private parentDropdown(dropdown: DropdownComponent, node: DiagramNode, below: readonly DiagramNode[]): void {
		dropdown.selectEl.addClass('easy-mermaid-parent');
		dropdown.selectEl.setAttribute('aria-label', 'Parent');
		if (node.parent === undefined) {
			dropdown.addOption('', ROOT_OPTION).setDisabled(true);
			return;
		}
		const excluded = new Set([node, ...below]);
		const candidates = treeOrder(this.diagram.nodes)
			.filter(({ node: n }) => !excluded.has(n))
			.map(({ node: n }) => ({ id: n.id, name: n.label || n.id }));
		dropdown
			.addOptions(choiceOptions(candidates))
			.setValue(node.parent)
			.onChange((parent) => {
				node.parent = parent;
				// 同じ親の子は並びの順に出るので、移した話題は新しい親の最後の子にする。
				this.diagram.nodes = [...this.diagram.nodes.filter((n) => n !== node), node];
				this.refresh();
			});
	}

	private descendants(node: DiagramNode): DiagramNode[] {
		const found: DiagramNode[] = [];
		const ids = new Set([node.id]);
		// 並びは深さ優先なので、子は親より後ろにある。
		for (const { node: n } of treeOrder(this.diagram.nodes)) {
			if (n.parent !== undefined && ids.has(n.parent)) {
				found.push(n);
				ids.add(n.id);
			}
		}
		return found;
	}

	private select(id: string): void {
		this.selectedId = id;
		const order = treeOrder(this.diagram.nodes);
		Array.from(this.nodesEl.children).forEach((rowEl, i) => rowEl.toggleClass('is-selected', order[i]?.node.id === id));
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
					.addOptions(fromOptions)
					.setValue(link.from)
					.onChange((from) => {
						link.from = from;
						this.changed();
					}))
				.addDropdown((dropdown) => dropdown
					.addOptions(choiceOptions(graph.links))
					.setValue(link.style)
					.onChange((style) => {
						link.style = style;
						this.changed();
					}))
				.addDropdown((dropdown) => dropdown
					.addOptions(toOptions)
					.setValue(link.to)
					.onChange((to) => {
						link.to = to;
						this.changed();
					}))
				.addText((text) => text
					.setPlaceholder('Label')
					.setValue(link.label)
					.onChange((label) => {
						link.label = label;
						this.changed();
					}))
				.addExtraButton((button) => button
					.setIcon('trash')
					.setTooltip(`Remove ${graph.terms.link}`)
					.onClick(() => {
						this.diagram.links = this.diagram.links.filter((l) => l !== link);
						this.refresh();
					}));
		}
	}

	private renderPreview(): void {
		void this.preview.render(generateMermaid(this.diagram));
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
		const { from, to, text } = planInsertion(note.lines, cursor, note.structure, toCodeBlock(generateMermaid(this.diagram)));
		editor.replaceRange(text, from, to);
		editor.setCursor(editor.offsetToPos(editor.posToOffset(from) + text.length));
		this.close();
	}
}

/** `participant` → `Participant`。 */
function capitalize(term: string): string {
	return term.charAt(0).toUpperCase() + term.slice(1);
}
