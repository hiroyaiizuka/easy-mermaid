import { App, Notice } from 'obsidian';
import { aiPrompt } from './core/ai-prompt';
import { type DiagramDefinition, pickDirection } from './core/diagram';
import { DIAGRAMS } from './core/diagrams';
import { PROMPT_COPIED } from './core/notices';
import type { OpenModal } from './parts';
import { AiPromptModal } from './ui/ai-prompt-modal';
import { PickModal } from './ui/pick-modal';

/**
 * 「Copy AI prompt」：図の種類を選ばせ、その種類と設定の向きの依頼文を clipboard に置く。ノートは変えない。
 * clipboard に書けなければ、依頼文を見せるモーダルを開いて手でコピーしてもらう。
 */
export function copyAiPrompt(app: App, defaultDirection: string, openModal: OpenModal): void {
	const look = { cls: 'easy-mermaid-prompt-type', placeholder: 'Which kind of diagram should the AI draw?', empty: 'No matching diagram type.' };
	const items = DIAGRAMS.map((definition) => ({ title: definition.name, value: definition }));
	openModal((onClosed) => new PickModal<DiagramDefinition>(app, look, items, (definition) => {
		const prompt = aiPrompt(definition, pickDirection(definition, defaultDirection));
		writeClipboard(prompt).then(() => {
			new Notice(PROMPT_COPIED);
		}, () => {
			openModal((onPromptClosed) => new AiPromptModal(app, prompt, writeClipboard, onPromptClosed));
		});
	}, onClosed));
}

/** clipboard に書く。clipboard の口が無ければ断る（逃げ道のモーダルに回す）。 */
async function writeClipboard(text: string): Promise<void> {
	if (!('clipboard' in navigator)) throw new Error('The clipboard is not available.');
	await navigator.clipboard.writeText(text);
}
