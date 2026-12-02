import { App, Editor } from 'obsidian';
import type { ClaudeCode } from './claude-code';
import { copyPrompt } from './copy-ai-prompt';
import { withAnswerActions } from './answer-actions';
import type { NoteView, OpenModal } from './parts';
import { AskClaudeCodeModal } from './ui/ask-claude-code-modal';

/**
 * 「Ask Claude Code for a diagram」：利用者の言葉と Copy AI prompt と同じ依頼文を手元の Claude Code に渡し、
 * 答えを Paste と同じ受け口に通す。GUI で開ける図は Insert のモーダル、開けない Mermaid は Preview only の画面を経てノートに入る。
 * 入れる所は、モーダルを開いたときのカーソルの位置（その後の編集に合わせて写した物）。
 */
export function askClaudeCode(
	app: App, editor: Editor, view: NoteView, setting: string, defaultDirection: string, claude: ClaudeCode, openModal: OpenModal,
): void {
	withAnswerActions(app, editor, view, setting, defaultDirection, openModal, (actions, onClosed) => new AskClaudeCodeModal(app, {
		ask: (prompt, onAsking) => claude.ask(prompt, onAsking),
		copyPrompt: (prompt, openChild) => copyPrompt(app, prompt, openChild),
	}, defaultDirection, actions, onClosed));
}
