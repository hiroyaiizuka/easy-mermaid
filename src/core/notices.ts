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
