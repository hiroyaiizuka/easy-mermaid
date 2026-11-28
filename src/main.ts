import { Editor, Plugin } from 'obsidian';
import { EasyMermaidSettings, EasyMermaidSettingTab, parseSettings } from './settings';
import { InsertDiagramModal } from './ui/insert-diagram-modal';

// main.ts は登録とライフサイクルだけ。機能は src/ の下のモジュールに置く。
export default class EasyMermaidPlugin extends Plugin {
	settings!: EasyMermaidSettings;
	private openModal: InsertDiagramModal | null = null;

	async onload() {
		await this.loadSettings();
		// プラグインを止めたら、開いているモーダルも閉じてタイマーと描画を片付ける。
		this.register(() => this.openModal?.close());

		this.addCommand({
			id: 'insert-diagram',
			name: 'Insert Mermaid diagram',
			editorCallback: (editor: Editor) => {
				this.openModal?.close();
				const modal = new InsertDiagramModal(this.app, editor, this.settings.defaultDirection, () => {
					if (this.openModal === modal) this.openModal = null;
				});
				this.openModal = modal;
				modal.open();
			},
		});

		this.addSettingTab(new EasyMermaidSettingTab(this.app, this));
	}

	async loadSettings() {
		this.settings = parseSettings(await this.loadData());
	}
}
