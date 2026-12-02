import { App, Platform, Plugin, PluginSettingTab, SettingDefinitionItem } from 'obsidian';
import { choiceOptions, pickChoice } from './core/diagram';
import { DIRECTIONS } from './core/diagrams/directions';
import { DEFAULT_PARTS_FOLDER, partsFolderOf } from './core/parts-folder';

export interface EasyMermaidSettings {
	defaultDirection: string;
	/** 部品ノートを保存し、一覧に出すフォルダ（Vault の中のパス）。 */
	partsFolder: string;
	/** 「Ask Claude Code for a diagram」を出すか（明示の opt-in。既定 off）。デスクトップアプリでだけ効く。 */
	useClaudeCode: boolean;
	/** claude の場所。空なら自動で探す。 */
	claudeCodePath: string;
}

export const DEFAULT_SETTINGS: EasyMermaidSettings = {
	defaultDirection: 'TB',
	partsFolder: DEFAULT_PARTS_FOLDER,
	useClaudeCode: false,
	claudeCodePath: '',
};

/** 「Use local Claude Code」の説明。README の「AI で作る」と同じ事実（通信するのは Claude Code で、プラグインではない）。 */
export const CLAUDE_CODE_DISCLOSURE = 'Runs your local Claude Code (claude -p). The plugin itself makes no network calls; Claude Code sends the prompt and your request to Anthropic and uses your own Claude plan. Nothing from your vault is sent.';

/** 保存された設定を読み、欠けた値や選べない値は既定に戻す。 */
export function parseSettings(stored: unknown): EasyMermaidSettings {
	const data = (typeof stored === 'object' && stored !== null ? stored : {}) as Partial<Record<keyof EasyMermaidSettings, unknown>>;
	const direction = typeof data.defaultDirection === 'string' ? data.defaultDirection : DEFAULT_SETTINGS.defaultDirection;
	return {
		defaultDirection: pickChoice(DIRECTIONS, direction),
		partsFolder: partsFolderOf(data.partsFolder),
		useClaudeCode: data.useClaudeCode === true,
		claudeCodePath: typeof data.claudeCodePath === 'string' ? data.claudeCodePath : DEFAULT_SETTINGS.claudeCodePath,
	};
}

/** 設定タブを持つプラグイン。値が変わったら `settingsChanged` で知らせる（コマンドの登録し直しなど）。 */
export interface SettingsHost extends Plugin {
	settings: EasyMermaidSettings;
	settingsChanged(key: string): void;
}

// 宣言型の設定（Obsidian 1.13 以降）。値の読み書きは既定で this.plugin.settings に対して行われ、saveData まで済む。
export class EasyMermaidSettingTab extends PluginSettingTab {
	constructor(app: App, private readonly host: SettingsHost) {
		super(app, host);
	}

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
			// Claude Code はデスクトップアプリでしか動かないので、モバイルでは出さない。
			{
				name: 'Use local Claude Code',
				desc: CLAUDE_CODE_DISCLOSURE,
				visible: () => Platform.isDesktopApp,
				control: {
					type: 'toggle',
					key: 'useClaudeCode',
					defaultValue: DEFAULT_SETTINGS.useClaudeCode,
				},
			},
			{
				name: 'Claude Code path',
				desc: 'The full path to the claude program. Leave empty to find it automatically.',
				visible: () => Platform.isDesktopApp && this.host.settings.useClaudeCode,
				control: {
					type: 'text',
					key: 'claudeCodePath',
					defaultValue: DEFAULT_SETTINGS.claudeCodePath,
					placeholder: 'Find automatically',
				},
			},
		];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		await super.setControlValue(key, value);
		this.host.settingsChanged(key);
		// 「Use local Claude Code」を切り替えたら、「Claude Code path」を出し入れする。
		this.refreshDomState();
	}
}
