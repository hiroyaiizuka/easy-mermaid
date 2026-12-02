/** GUI で開けないブロック（手書き・形を崩した物）で「Edit Mermaid block in GUI」を打ったときに知らせる文（Preview only）。 */
export const NOT_MADE_BY_GUI = 'This Mermaid block was not made by the GUI (or was edited by hand), so it can\'t be opened here. Nothing was changed.';

/** 写し（Canvas の text ノード、Excalidraw の図形）を置いたときに知らせる文。 */
export const COPY_NOTICE = 'This is a copy. Editing the part will not update it.';

/** エディタの構文木が読めず、図を入れてよい所が分からないとき。 */
export const NO_EDITOR = 'Easy Mermaid cannot read this editor, so it cannot tell where a diagram can go.';

/** モーダルを開いている間にノートが差し替わり、入れる所を写せなくなったとき（文の後ろに、何をしなかったかを足す）。 */
export const PLACE_LOST = 'The note was replaced while this was open, so the place to insert was lost.';

/** 「Copy AI prompt」が依頼文を clipboard に置いたときに知らせる文。 */
export const PROMPT_COPIED = 'Copied. Paste it into your AI, then run “Paste diagram from AI”.';

/** clipboard に書けず、手でコピーしてもらうときの文。 */
export const COPY_BY_HAND = 'Press Ctrl+C (Cmd+C on macOS) to copy the selected prompt.';

/** 「Paste diagram from AI」で、GUI の形でない Mermaid を貼ったときの印（Preview only）。 */
export const PREVIEW_ONLY = 'Preview only. The GUI can’t open this diagram (not in the shape the GUI writes), but you can insert it or save it as a part.';

/** 「Ask Claude Code for a diagram」で、claude が見つからなかったとき（設定の「Claude Code path」が空で、自動で探しても無い）。 */
export const CLAUDE_NOT_FOUND = 'Claude Code was not found. Install it (https://claude.com/claude-code) or set its path in Settings → Easy Mermaid → Claude Code path. Copy AI prompt still works without it.';

/** 設定の「Claude Code path」の場所に、実行できる claude が無いとき。 */
export function claudePathUnusable(path: string): string {
	return `Claude Code could not be run from ${path}. Fix Settings → Easy Mermaid → Claude Code path, or leave it empty to find it automatically.`;
}

/** 「Ask」を押してから答えが来るまでの表示（経過秒）。 */
export function askingClaude(seconds: number): string {
	return `Asking Claude Code… ${seconds} s`;
}

/** claude の場所を探している間の表示（ログインシェルに聞くのは 3 秒まで）。 */
export const LOOKING_FOR_CLAUDE = 'Looking for Claude Code…';

/** 時間切れで止めたとき。 */
export function claudeTimedOut(seconds: number): string {
	return `Claude Code did not answer within ${seconds} s, so it was stopped.`;
}

/** Claude Code が答えなかった・図を返さなかったときの文の頭（後ろに理由）。 */
export const CLAUDE_FAILED = 'Claude Code could not make the diagram.';

/** Node の子プロセスを起こせない所（モバイル）で呼ばれたとき。コマンドはデスクトップアプリでしか登録しないので、ふつうは出ない。 */
export const CLAUDE_DESKTOP_ONLY = 'Claude Code can only be run from the Obsidian desktop app.';

/** claude が見つからない・起こせないときの文の頭（後ろに理由）。Claude Code は動いていない。 */
export const CLAUDE_NOT_RUN = 'Claude Code could not be run.';
