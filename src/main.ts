import { Editor, MarkdownFileInfo, MarkdownView, Modal, Plugin } from 'obsidian';
import { copyAiPrompt } from './copy-ai-prompt';
import { editBlockAtCursor } from './edit-block';
import { positionTracking } from './editor-structure';
import { extractBlockAtCursor, insertFromLibrary, type OpenModal } from './parts';
import { pasteFromAi } from './paste-from-ai';
import { libraryPartSender, sendBlockToCanvas } from './send-to-canvas';
import { libraryPartToExcalidraw, sendBlockToExcalidraw } from './send-to-excalidraw';
import { partsFolderOf } from './core/parts-folder';
import { EasyMermaidSettings, EasyMermaidSettingTab, parseSettings } from './settings';
import { InsertDiagramModal } from './ui/insert-diagram-modal';

// main.ts は登録とライフサイクルだけ。機能は src/ の下のモジュールに置く。
export default class EasyMermaidPlugin extends Plugin {
	settings!: EasyMermaidSettings;
	private openModal: Modal | null = null;

	async onload() {
		await this.loadSettings();
		// プラグインを止めたら、開いているモーダルも閉じてタイマーと描画を片付ける。
		this.register(() => this.openModal?.close());
		this.registerEditorExtension(positionTracking);

		this.addCommand({
			id: 'insert-diagram',
			name: 'Insert Mermaid diagram',
			editorCallback: (editor: Editor) => {
				this.showModal((onClosed) => new InsertDiagramModal(this.app, editor, this.settings.defaultDirection, onClosed));
			},
		});

		this.addCommand({
			id: 'extract-block',
			name: 'Extract Mermaid block to note',
			editorCallback: (editor: Editor, view: MarkdownView | MarkdownFileInfo) => {
				extractBlockAtCursor(this.app, editor, view, this.partsFolder, (create) => this.showModal(create));
			},
		});

		this.addCommand({
			id: 'edit-block',
			name: 'Edit Mermaid block in GUI',
			editorCallback: (editor: Editor, view: MarkdownView | MarkdownFileInfo) => {
				editBlockAtCursor(this.app, editor, view, this.settings.defaultDirection, (create) => this.showModal(create));
			},
		});

		this.addCommand({
			id: 'insert-from-library',
			name: 'Insert Mermaid block from library',
			editorCallback: (editor: Editor, view: MarkdownView | MarkdownFileInfo) => {
				const open: OpenModal = (create) => this.showModal(create);
				insertFromLibrary(this.app, editor, view, this.partsFolder, open, [
					{ title: 'Send to canvas', note: 'Place it on a canvas', send: libraryPartSender(this.app, view, open) },
					{ title: 'Send to Excalidraw', note: 'Place it in a drawing (needs Excalidraw and Excalidraw Extras)', send: libraryPartToExcalidraw(this.app, view, open) },
				]);
			},
		});

		this.addCommand({
			id: 'send-to-canvas',
			name: 'Send Mermaid block to canvas',
			editorCallback: (editor: Editor, view: MarkdownView | MarkdownFileInfo) => {
				sendBlockToCanvas(this.app, editor, view, this.partsFolder, (create) => this.showModal(create));
			},
		});

		this.addCommand({
			id: 'send-to-excalidraw',
			name: 'Send Mermaid block to Excalidraw',
			editorCallback: (editor: Editor, view: MarkdownView | MarkdownFileInfo) => {
				sendBlockToExcalidraw(this.app, editor, view, this.partsFolder, (create) => this.showModal(create));
			},
		});

		this.addCommand({
			id: 'copy-ai-prompt',
			name: 'Copy AI prompt',
			editorCallback: () => {
				copyAiPrompt(this.app, this.settings.defaultDirection, (create) => this.showModal(create));
			},
		});

		this.addCommand({
			id: 'paste-from-ai',
			name: 'Paste diagram from AI',
			editorCallback: (editor: Editor, view: MarkdownView | MarkdownFileInfo) => {
				pasteFromAi(this.app, editor, view, this.partsFolder, this.settings.defaultDirection, (create) => this.showModal(create));
			},
		});

		this.addSettingTab(new EasyMermaidSettingTab(this.app, this));
	}

	/** 設定タブは入力をそのまま書くので、使うときに整える。 */
	private get partsFolder(): string {
		return partsFolderOf(this.settings.partsFolder);
	}

	/** 開いているモーダルは 1 つだけにし、プラグインを止めたときに閉じられるよう覚えておく。 */
	private showModal(create: (onClosed: () => void) => Modal): void {
		this.openModal?.close();
		const modal = create(() => {
			if (this.openModal === modal) this.openModal = null;
		});
		this.openModal = modal;
		modal.open();
	}

	async loadSettings() {
		this.settings = parseSettings(await this.loadData());
	}
}
