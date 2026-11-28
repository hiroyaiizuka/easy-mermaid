import { Editor, Plugin } from 'obsidian';
import { EasyMermaidSettings, EasyMermaidSettingTab, parseSettings } from './settings';
import { InsertDiagramModal } from './ui/insert-diagram-modal';

// main.ts は登録とライフサイクルだけ。機能は src/ の下のモジュールに置く。
export default class EasyMermaidPlugin extends Plugin {
	settings!: EasyMermaidSettings;

	async onload() {
		await this.loadSettings();

		this.addCommand({
			id: 'insert-diagram',
			name: 'Insert Mermaid diagram',
			editorCallback: (editor: Editor) => {
				new InsertDiagramModal(this.app, editor, this.settings.defaultDirection).open();
			},
		});

		this.addSettingTab(new EasyMermaidSettingTab(this.app, this));
	}

	async loadSettings() {
		this.settings = parseSettings(await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
