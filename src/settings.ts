import { PluginSettingTab, SettingDefinitionItem } from 'obsidian';
import { FLOWCHART } from './core/diagrams/flowchart';

export interface EasyMermaidSettings {
	defaultDirection: string;
}

export const DEFAULT_SETTINGS: EasyMermaidSettings = {
	defaultDirection: 'TB',
};

// 宣言型の設定（Obsidian 1.13 以降）。値の読み書きは既定で this.plugin.settings に対して行われ、saveData まで済む。
export class EasyMermaidSettingTab extends PluginSettingTab {
	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: 'Default direction',
				desc: 'The direction a new flowchart starts with.',
				control: {
					type: 'dropdown',
					key: 'defaultDirection',
					defaultValue: DEFAULT_SETTINGS.defaultDirection,
					options: Object.fromEntries(FLOWCHART.directions.map((d) => [d.id, d.name])),
				},
			},
		];
	}
}
