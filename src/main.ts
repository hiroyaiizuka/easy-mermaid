import { Editor, MarkdownFileInfo, MarkdownView, Modal, Platform, Plugin } from 'obsidian';
import { askClaudeCode } from './ask-claude-code';
import { ClaudeCode } from './claude-code';
import { copyAiPrompt } from './copy-ai-prompt';
import { editBlockAtCursor } from './edit-block';
import { positionTracking } from './editor-structure';
import { extractBlockAtCursor, insertFromLibrary, type OpenModal } from './parts';
import { pasteFromAi } from './paste-from-ai';
import { libraryPartSender, sendBlockToCanvas } from './send-to-canvas';
import { libraryPartToExcalidraw, sendBlockToExcalidraw } from './send-to-excalidraw';
import { partsFolderOf } from './core/parts-folder';
import { EasyMermaidSettings, EasyMermaidSettingTab, parseSettings, type SettingsHost } from './settings';
import { InsertDiagramModal } from './ui/insert-diagram-modal';

// main.ts は登録とライフサイクルだけ。機能は src/ の下のモジュールに置く。
export default class EasyMermaidPlugin extends Plugin implements SettingsHost {
	settings!: EasyMermaidSettings;
	private openModal: Modal | null = null;
	private claudeCode!: ClaudeCode;
	/** 「Ask Claude Code for a diagram」を今登録しているか（設定で出し入れする）。 */
	private askRegistered = false;

	async onload() {
		await this.loadSettings();
		// プラグインを止めたら、開いているモーダルも閉じてタイマーと描画を片付ける。
		this.register(() => this.openModal?.close());
		this.registerEditorExtension(positionTracking);
		this.claudeCode = new ClaudeCode(() => this.settings.claudeCodePath);
		// プラグインを止めたら、走っている Claude Code も止める（SIGTERM → 2 秒後に SIGKILL）。
		this.register(() => this.claudeCode.stop());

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

		this.syncAskClaudeCode();
		this.addSettingTab(new EasyMermaidSettingTab(this.app, this));
	}

	/** 設定タブで値が変わったとき。Claude Code の設定なら覚えた claude の場所を捨て、コマンドを出し入れする（再読み込みは要らない）。 */
	settingsChanged(key: string): void {
		if (key === 'useClaudeCode' || key === 'claudeCodePath') this.claudeCode.forget();
		// オプトインを取り下げたら、走っている Ask も止める（その答えをノートに入れない）。
		if (!this.settings.useClaudeCode) this.claudeCode.stop();
		this.syncAskClaudeCode();
	}

	/** 「Ask Claude Code for a diagram」は、設定 `useClaudeCode` が on で、デスクトップアプリの時だけ登録する（モバイルでは on でも出さない）。 */
	private syncAskClaudeCode(): void {
		const wanted = this.settings.useClaudeCode && Platform.isDesktopApp;
		if (wanted === this.askRegistered) return;
		this.askRegistered = wanted;
		if (!wanted) {
			this.removeCommand('ask-claude-code');
			return;
		}
		this.addCommand({
			id: 'ask-claude-code',
			name: 'Ask Claude Code for a diagram',
			editorCallback: (editor: Editor, view: MarkdownView | MarkdownFileInfo) => {
				askClaudeCode(this.app, editor, view, this.partsFolder, this.settings.defaultDirection, this.claudeCode, (create) => this.showModal(create));
			},
		});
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
