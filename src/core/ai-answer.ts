import { PROMPT_REQUEST } from './ai-prompt';
import type { Diagram } from './diagram';
import type { Problem } from './parse';
import { receiveDiagram } from './receive';

/**
 * 「Paste diagram from AI」に貼られた AI の答えを、どう開くか。
 * - `empty`：何も貼られていない（Open in GUI は押せない）。
 * - `gui`：GUI で開ける。いつもの Insert のモーダルで開く。
 * - `previewOnly`：Mermaid だが GUI の形でない。描画を見せ、そのまま挿入するか部品にする（GUI では直せない）。
 * - `invalid`：JSON として読めないか、JSON の欄が合わない。描く Mermaid が無いので、理由だけを見せる。
 */
export type PastedAnswer
	= | { kind: 'empty' }
		| { kind: 'gui'; diagram: Diagram }
		| { kind: 'previewOnly'; source: string; problems: Problem[] }
		| { kind: 'invalid'; reasons: string[] };

export function readAnswer(text: string): PastedAnswer {
	if (text.trim() === '') return { kind: 'empty' };
	// 「Copy AI prompt」の依頼文そのもの（AI の答えをコピーし忘れた）。依頼文の見本を答えとして開かない。
	if (text.includes(PROMPT_REQUEST.trim())) return { kind: 'invalid', reasons: [PROMPT_NOT_ANSWER] };
	const answer = extractAnswer(text);
	if (answer === '') return { kind: 'invalid', reasons: [NO_DIAGRAM] };
	const reception = receiveDiagram(answer);
	switch (reception.status) {
		case 'ok':
			return { kind: 'gui', diagram: reception.diagram };
		case 'unreadable':
			return { kind: 'invalid', reasons: [reception.message] };
		case 'refused':
			return reception.format === 'json'
				? { kind: 'invalid', reasons: reception.problems.map((problem) => problem.message) }
				: { kind: 'previewOnly', source: answer, problems: reception.problems };
	}
}

/** 貼った文はあるが、取り出した図が空のとき（中身の無い ```mermaid ブロックだけ、など）。 */
export const NO_DIAGRAM = 'No diagram was found in the pasted text. Paste the ```mermaid block (or the JSON) from the answer.';

/** 貼った文が、AI の答えではなく「Copy AI prompt」の依頼文のとき。 */
export const PROMPT_NOT_ANSWER = 'This is the prompt from “Copy AI prompt”, not the AI’s answer. Send it to your AI, then copy the answer and paste it here.';

/** clipboard の文字を、開いたときに欄に入れてよいか。AI の答えらしい物（フェンス・Mermaid の頭の行・JSON）だけにする（パスワードなどを見せない）。 */
export function looksLikeAnswer(text: string): boolean {
	if (text.includes(PROMPT_REQUEST.trim())) return false;
	const kind = readAnswer(text).kind;
	if (kind === 'gui') return true;
	return kind !== 'empty' && (/^ *(?:`{3,}|~{3,})/m.test(text) || /^\s*\{/.test(text) || /^\s*(?:flowchart|graph|sequenceDiagram|stateDiagram|mindmap)\b/.test(text));
}

// 答えはノートではないので、リストの中のように字下げしたフェンスも読む（字下げは中身の行から同じ幅だけ落とす）。
const OPENING_FENCE = /^( *)(`{3,}|~{3,})(.*)$/;
const CLOSING_FENCE = /^ *(`{3,}|~{3,})[ \t]*$/;

/**
 * AI の答えから図だけを取り出す。フェンスと前後の説明文は落とす。
 * 中身のある最初の ```mermaid ブロック（閉じていなければ最後まで）、無ければ ```json ブロック、無ければ言語の無い ``` ブロックの中身。
 * どれも無ければ全体。
 */
export function extractAnswer(text: string): string {
	const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
	const blocks = ['mermaid', 'json', ''].map((language) => fencedBlock(lines, language));
	// 中身のあるブロックを先に。中身の無いブロックしか無ければ、図が無い（全体を図として読まない）。
	const fenced = blocks.find((block) => block !== null && block.length > 0) ?? blocks.find((block) => block !== null) ?? null;
	// 前後の空行は落とす。最初の行の字下げは残す（受け口が、GUI の形でないと断れるように）。
	return (fenced ?? unfencedJson(lines) ?? lines).join('\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd();
}

/** フェンスの無い JSON の前後に説明文があるとき（`Here is the JSON:` の次の行から `{ … }`）、`{` の行から最後の `}` の行まで。 */
function unfencedJson(lines: readonly string[]): string[] | null {
	const start = lines.findIndex((line) => line.trimStart().startsWith('{'));
	const fromEnd = [...lines].reverse().findIndex((line) => line.trimEnd().endsWith('}'));
	const end = fromEnd === -1 ? -1 : lines.length - 1 - fromEnd;
	return start > 0 && end >= start ? lines.slice(start, end + 1) : null;
}

/**
 * info 文字列の最初の語が `language`（空なら言語の無い物）の、中身のある最初のフェンスの中の行。閉じていなければ最後まで。
 * その言語のフェンスが中身の無い物だけなら空（図が無いと知らせる）。その言語のフェンスが無ければ null。
 */
function fencedBlock(lines: readonly string[], language: string): string[] | null {
	let found: string[] | null = null;
	for (let start = 0; start < lines.length; start++) {
		const open = lines[start]?.match(OPENING_FENCE);
		const fence = open?.[2];
		// バッククォートのフェンスの info にバッククォートは来ない（```mermaid``` と書いた行は、文の中のコード）。
		if (!open || !fence || (fence.startsWith('`') && open[3]?.includes('`'))) continue;
		let end = start + 1;
		while (end < lines.length && !closes(lines[end] ?? '', fence)) end++;
		const indent = open[1]?.length ?? 0;
		const body = lines.slice(start + 1, end).map((line) => line.slice(Math.min(indent, line.length - line.trimStart().length)));
		if ((open[3]?.trim().split(/\s+/)[0]?.toLowerCase() ?? '') === language) {
			if (body.some((line) => line.trim() !== '')) return body;
			found = [];
		}
		// フェンスの中のフェンスらしい行は、別のブロックの始まりではない。閉じていなければ最後まで中。
		start = end;
	}
	return found;
}

function closes(line: string, fence: string): boolean {
	const close = line.match(CLOSING_FENCE)?.[1];
	return close !== undefined && close[0] === fence[0] && close.length >= fence.length;
}

/** 理由を、最初の `limit` 件と残りの件数にする（モーダルに小さく出す）。 */
export function shortReasons(reasons: readonly string[], limit = 3): string[] {
	const shown = reasons.slice(0, limit);
	const more = reasons.length - shown.length;
	return more > 0 ? [...shown, `…and ${more} more.`] : shown;
}
