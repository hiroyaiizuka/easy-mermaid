import type { EditorView } from '@codemirror/view';
import { App, ButtonComponent, debounce, DropdownComponent, Editor, EditorPosition, Modal, Notice, Setting } from 'obsidian';
import { choiceOptions, type Diagram, type DiagramDefinition, pickDirection } from '../core/diagram';
import { DIAGRAMS, diagramDefinition } from '../core/diagrams';
import { generateMermaid, toCodeBlock } from '../core/generate';
import { planInsertion } from '../core/insertion';
import { editorView, type PositionTracker, readNote, trackPosition } from '../editor-structure';
import { MermaidPreview } from '../preview';

const PREVIEW_DELAY_MS = 300;

export class InsertDiagramModal extends Modal {
	private readonly cursor: EditorPosition;
	private readonly view: EditorView | null;
	private tracker: PositionTracker | null = null;
	private diagram: Diagram;
	/** 最後に選んだ向き。向きの無い図を挟んでも、次の向きのある図に引き継ぐ。 */
	private preferredDirection: string;
	private nextNodeNumber = 1;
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

		new Setting(form).setName('Diagram type').addDropdown((dropdown) => dropdown
			.addOptions(choiceOptions(DIAGRAMS))
			.setValue(this.diagram.type)
			.onChange((type) => {
				this.diagram = this.emptyDiagram(diagramDefinition(type));
				this.nextNodeNumber = 1;
				this.renderDefinition();
				this.refresh();
			}));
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

	private addNode(): void {
		const number = this.nextNodeNumber++;
		this.diagram.nodes.push({
			id: `n${number}`,
			label: `${capitalize(this.definition.terms.node)} ${number}`,
			shape: this.definition.shapes[0].id,
		});
		this.refresh();
	}

	private addLink(): void {
		const [first, second] = this.diagram.nodes;
		if (!first) {
			const { node, link } = this.definition.terms;
			new Notice(`Add a ${node} before adding a ${link}.`);
			return;
		}
		this.diagram.links.push({
			from: first.id,
			to: (second ?? first).id,
			style: this.definition.links[0].id,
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

	/** 図の種類で変わる所（向きの選択肢と、ノードと辺の呼び名）を描き直す。 */
	private renderDefinition(): void {
		const { directions, terms } = this.definition;
		this.directionSetting.settingEl.toggle(directions !== undefined);
		this.directionDropdown.selectEl.empty();
		if (directions) this.directionDropdown.addOptions(choiceOptions(directions)).setValue(this.diagram.direction);
		this.nodesHeading.setName(terms.nodes);
		this.addNodeButton.setButtonText(`Add ${terms.node}`);
		this.linksHeading.setName(terms.links);
		this.addLinkButton.setButtonText(`Add ${terms.link}`);
	}

	private renderNodes(): void {
		this.nodesEl.empty();
		for (const node of this.diagram.nodes) {
			new Setting(this.nodesEl)
				.setClass('easy-mermaid-node')
				.addText((text) => text
					.setPlaceholder('Label')
					.setValue(node.label)
					.onChange((label) => {
						node.label = label;
						this.renameNodeInLinks(node.id, label || node.id);
						this.changed();
					}))
				.addDropdown((dropdown) => dropdown
					.addOptions(choiceOptions(this.definition.shapes))
					.setValue(node.shape)
					.onChange((shape) => {
						node.shape = shape;
						this.changed();
					}))
				.addExtraButton((button) => button
					.setIcon('trash')
					.setTooltip(`Remove ${this.definition.terms.node}`)
					.onClick(() => {
						this.diagram.nodes = this.diagram.nodes.filter((n) => n !== node);
						this.diagram.links = this.diagram.links.filter((l) => l.from !== node.id && l.to !== node.id);
						this.refresh();
					}));
		}
	}

	/** 矢印の始点・終点の選択肢の表示名だけを直す。入力のたびに矢印の行を作り直さない。 */
	private renameNodeInLinks(id: string, name: string): void {
		for (const option of Array.from(this.linksEl.querySelectorAll('option'))) {
			if (option.value === id) option.textContent = name;
		}
	}

	private renderLinks(): void {
		this.linksEl.empty();
		const nodes = this.diagram.nodes.map((n) => ({ id: n.id, name: n.label || n.id }));
		const ends = this.definition.linkEnds;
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
					.addOptions(choiceOptions(this.definition.links))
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
					.setTooltip(`Remove ${this.definition.terms.link}`)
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
