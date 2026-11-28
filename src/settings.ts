import { PluginSettingTab, SettingDefinitionItem } from 'obsidian';
import { choiceOptions, pickDirection } from './core/diagram';
import { FLOWCHART } from './core/diagrams/flowchart';

export interface EasyMermaidSettings {
	defaultDirection: string;
}

export const DEFAULT_SETTINGS: EasyMermaidSettings = {
	defaultDirection: 'TB',
};

/** 保存された設定を読み、欠けた値や選べない値は既定に戻す。 */
export function parseSettings(stored: unknown): EasyMermaidSettings {
	const data = (typeof stored === 'object' && stored !== null ? stored : {}) as Partial<Record<keyof EasyMermaidSettings, unknown>>;
	const direction = typeof data.defaultDirection === 'string' ? data.defaultDirection : DEFAULT_SETTINGS.defaultDirection;
	return { defaultDirection: pickDirection(FLOWCHART, direction) };
}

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
					options: choiceOptions(FLOWCHART.directions),
				},
			},
		];
	}
}
