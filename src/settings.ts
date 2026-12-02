import { PluginSettingTab, SettingDefinitionItem } from 'obsidian';
import { choiceOptions, pickChoice } from './core/diagram';
import { DIRECTIONS } from './core/diagrams/directions';
import { DEFAULT_PARTS_FOLDER, partsFolderOf } from './core/parts-folder';

export interface EasyMermaidSettings {
	defaultDirection: string;
	/** 部品ノートを保存し、一覧に出すフォルダ（Vault の中のパス）。 */
	partsFolder: string;
}

export const DEFAULT_SETTINGS: EasyMermaidSettings = {
	defaultDirection: 'TB',
	partsFolder: DEFAULT_PARTS_FOLDER,
};

/** 保存された設定を読み、欠けた値や選べない値は既定に戻す。 */
export function parseSettings(stored: unknown): EasyMermaidSettings {
	const data = (typeof stored === 'object' && stored !== null ? stored : {}) as Partial<Record<keyof EasyMermaidSettings, unknown>>;
	const direction = typeof data.defaultDirection === 'string' ? data.defaultDirection : DEFAULT_SETTINGS.defaultDirection;
	return { defaultDirection: pickChoice(DIRECTIONS, direction), partsFolder: partsFolderOf(data.partsFolder) };
}

// 宣言型の設定（Obsidian 1.13 以降）。値の読み書きは既定で this.plugin.settings に対して行われ、saveData まで済む。
export class EasyMermaidSettingTab extends PluginSettingTab {
	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: 'Default direction',
				desc: 'The direction a new diagram starts with. Diagram types without a direction, such as sequence diagrams, ignore it.',
				control: {
					type: 'dropdown',
					key: 'defaultDirection',
					defaultValue: DEFAULT_SETTINGS.defaultDirection,
					options: choiceOptions(DIRECTIONS),
				},
			},
			{
				name: 'Parts folder',
				desc: 'Where extracted Mermaid blocks are saved as notes. Notes in this folder are listed when you insert from the library.',
				control: {
					type: 'text',
					key: 'partsFolder',
					defaultValue: DEFAULT_SETTINGS.partsFolder,
					placeholder: DEFAULT_SETTINGS.partsFolder,
				},
			},
		];
	}
}
