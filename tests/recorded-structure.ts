import type { NoteStructure } from '../src/core/insertion';
import { type LineTokens, type ParseMarkdown, readStructure } from '../src/core/note-structure';
import { RECORDING } from './obsidian-tokens';

// 印は、Obsidian のエディタの構文木から記録した物（e2e/specs/markdown-tokens.spec.ts が今の版と同じかを見る）。
const TOKEN = /^(.*)@(\d+)-(\d+)$/;

export function tokensFor(text: string): LineTokens[] {
	const snippet = RECORDING.snippets.find((snippet) => snippet.text === text);
	if (!snippet) throw new Error(`not recorded: ${JSON.stringify(text)}`);
	return snippet.tokens.map((line) => line.map((token) => {
		const [, name = '', from = '', to = ''] = token.match(TOKEN) ?? [];
		return { classes: name.split('_'), from: Number(from), to: Number(to) };
	}));
}

export const parse: ParseMarkdown = (lines) => tokensFor(lines.join('\n'));

/** 記録した印から読んだ、ノートの構造の事実。 */
export const recordedStructure = (text: string): NoteStructure => readStructure(text.split('\n'), tokensFor(text), parse);
