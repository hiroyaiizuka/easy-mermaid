import { Editor, Plugin } from 'obsidian';
import { FLOWCHART } from './core/diagrams/flowchart';
import { DEFAULT_SETTINGS, EasyMermaidSettings, EasyMermaidSettingTab } from './settings';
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
		const stored = (await this.loadData()) as Partial<EasyMermaidSettings> | null;
		const settings = Object.assign({}, DEFAULT_SETTINGS, stored);
		if (!FLOWCHART.directions.some((d) => d.id === settings.defaultDirection)) {
			settings.defaultDirection = DEFAULT_SETTINGS.defaultDirection;
		}
		this.settings = settings;
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}
