import { PluginSettingTab, SettingDefinitionItem } from 'obsidian';
import { choiceOptions, pickDirection } from './core/diagram';
import { FLOWCHART } from './core/diagrams/flowchart';

export interface EasyMermaidSettings {
	defaultDirection: string;
	/** 部品ノートを保存し、一覧に出すフォルダ（Vault の中のパス）。 */
	partsFolder: string;
}

export const DEFAULT_SETTINGS: EasyMermaidSettings = {
	defaultDirection: 'TB',
	partsFolder: 'Mermaid',
};

/** 保存された設定を読み、欠けた値や選べない値は既定に戻す。 */
export function parseSettings(stored: unknown): EasyMermaidSettings {
	const data = (typeof stored === 'object' && stored !== null ? stored : {}) as Partial<Record<keyof EasyMermaidSettings, unknown>>;
	const direction = typeof data.defaultDirection === 'string' ? data.defaultDirection : DEFAULT_SETTINGS.defaultDirection;
	return { defaultDirection: pickDirection(FLOWCHART, direction), partsFolder: partsFolderOf(data.partsFolder) };
}

/**
 * 部品ノートのフォルダ。前後の `/` と空白を落とし、空なら既定に戻す。
 * 設定タブは入力をそのまま settings に書くので、使うたびにもこれを通す。
 */
export function partsFolderOf(value: unknown): string {
	const folder = typeof value === 'string' ? value.trim().replace(/^[\s/]+|[\s/]+$/g, '') : '';
	return folder || DEFAULT_SETTINGS.partsFolder;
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
