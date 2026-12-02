import { PROMPT_REQUEST } from './ai-prompt';
import type { Diagram } from './diagram';
import { DIAGRAMS } from './diagrams';
import { isObject } from './json';
import type { Problem } from './parse';
import { receiveDiagram } from './receive';

/**
 * 「Paste diagram from AI」に貼られた AI の答えを、どう開くか。
 * - `empty`：何も貼られていない（Open in GUI は押せない）。
 * - `gui`：GUI で開ける。いつもの Insert のモーダルで開く。
 * - `previewOnly`：Mermaid だが GUI の形でない。描画を見せ、そのまま挿入するか部品にする（GUI では直せない）。
 * - `invalid`：図が無い・依頼文そのもの・JSON として読めない・JSON の欄が合わない。描く Mermaid が無いので、理由だけを見せる。
 */
export type PastedAnswer
	= | { kind: 'empty' }
		| { kind: 'gui'; diagram: Diagram }
		| { kind: 'previewOnly'; source: string; problems: Problem[] }
		| { kind: 'invalid'; reasons: string[] };

/** 貼った文はあるが、取り出した図が空のとき（中身の無い ```mermaid ブロックだけ、など）。 */
export const NO_DIAGRAM = 'No diagram was found in the pasted text. Paste the ```mermaid block (or the JSON) from the answer.';

/** 貼った文が、AI の答えではなく「Copy AI prompt」の依頼文のとき。 */
export const PROMPT_NOT_ANSWER = 'This is the prompt from “Copy AI prompt”, not the AI’s answer. Send it to your AI, then copy the answer and paste it here.';

/** ```json のブロックの中身が、JSON のオブジェクト 1 つでないとき（配列で包んだ・前に注釈がある、など）。 */
export const NOT_ONE_OBJECT = 'The ```json block must hold one Diagram JSON object, starting with "{".';

/** 開いたときに clipboard から欄に入れる文の長さの上限（大きな文書を、答えか見るためだけに読まない）。 */
const PREFILL_LIMIT = 100_000;

export function readAnswer(text: string): PastedAnswer {
	if (text.trim() === '') return { kind: 'empty' };
	const found = locateAnswer(text);
	if (found.from === 'prompt') return { kind: 'invalid', reasons: [PROMPT_NOT_ANSWER] };
	if (found.text === '') return { kind: 'invalid', reasons: [NO_DIAGRAM] };
	// ```json の中身は JSON として読む（Mermaid として Preview only にしない）。
	if (found.from === 'json' && !found.text.trimStart().startsWith('{')) return { kind: 'invalid', reasons: [NOT_ONE_OBJECT] };
	const reception = receiveDiagram(found.text);
	switch (reception.status) {
		case 'ok':
			return { kind: 'gui', diagram: reception.diagram };
		case 'unreadable':
			return { kind: 'invalid', reasons: [reception.message] };
		case 'refused':
			return reception.format === 'json'
				? { kind: 'invalid', reasons: reception.problems.map((problem) => problem.message) }
				: { kind: 'previewOnly', source: found.text, problems: reception.problems };
	}
}

/**
 * clipboard の文字を、開いたときに欄に入れてよいか。AI の答えらしい物だけにする（パスワードや鍵などを見せない）：
 * ```mermaid のブロックか Mermaid の図の種類の頭の行で始まる物、または `type` が図の種類の id の Diagram JSON（```json の中でも）。
 */
export function looksLikeAnswer(text: string): boolean {
	if (text.length > PREFILL_LIMIT) return false;
	const found = locateAnswer(text);
	switch (found.from) {
		case 'mermaid':
			return found.text !== '';
		case 'prompt':
			return false;
		default:
			return MERMAID_HEADER.test(found.text) || isDiagramJson(found.text);
	}
}

/** `type` が図の種類の id の JSON オブジェクトか（鍵の入った JSON などを、答えとして見せない）。 */
function isDiagramJson(text: string): boolean {
	try {
		const value: unknown = JSON.parse(text);
		return isObject(value) && DIAGRAMS.some((definition) => definition.id === value.type);
	} catch {
		return false;
	}
}

/** Mermaid の図の種類の頭の行（GUI が書く 4 種と、AI がよく書く手書きの形）。 */
const MERMAID_HEADER = /^(?:flowchart|graph|sequenceDiagram|stateDiagram(?:-v2)?|mindmap)\b/;

/**
 * AI の答えから図だけを取り出す。フェンスと前後の説明文は落とす。
 * 中身のある最初の ```mermaid（か ```mmd）ブロック（閉じていなければ最後まで）、無ければ ```json ブロック、無ければ言語の無い ``` ブロックの中身。
 * どれも無ければ、説明文に挟まれた JSON（`{` の行から最後の `}` の行まで）、それも無ければ全体。
 */
export function extractAnswer(text: string): string {
	return locateAnswer(text).text;
}

type Located = { from: 'mermaid' | 'json' | 'bare' | 'unfencedJson' | 'whole' | 'prompt'; text: string };

function locateAnswer(text: string): Located {
	let lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
	// 依頼文ごと貼られたら、依頼文の最後の行（利用者が欲しい図を書く行）より後ろだけを答えとして読む（依頼文の見本を答えにしない）。
	const request = PROMPT_REQUEST.trim();
	const last = lines.map((line) => line.includes(request)).lastIndexOf(true);
	const afterPrompt = last !== -1;
	if (afterPrompt) lines = lines.slice(last + 1);
	const blocks = (['mermaid', 'json', 'bare'] as const).map((from) => ({ from, lines: fencedBlock(lines, from) }));
	// 中身のあるブロックを先に。中身の無いブロックしか無ければ、図が無い（全体を図として読まない）。
	const fenced = blocks.find((block) => block.lines !== null && block.lines.length > 0) ?? blocks.find((block) => block.lines !== null);
	if (fenced?.lines) return { from: fenced.from, text: tidy(fenced.lines) };
	const json = unfencedJson(lines);
	if (json) return { from: 'unfencedJson', text: tidy(json) };
	// 依頼文の後ろに図が無ければ、AI の答えではなく依頼文が貼られた。
	if (afterPrompt) return { from: 'prompt', text: '' };
	return { from: 'whole', text: tidy(lines) };
}

/** 前後の空行は落とす。最初の行の字下げは残す（受け口が、GUI の形でないと断れるように）。 */
function tidy(lines: readonly string[]): string {
	return lines.join('\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd();
}

/** フェンスの無い JSON（前後に説明文があってもよい）：`{` で始まる行の `{` から、対になる `}` まで（文字列の中の括弧は数えない）。 */
function unfencedJson(lines: readonly string[]): string[] | null {
	const start = lines.findIndex((line) => line.trimStart().startsWith('{'));
	if (start === -1) return null;
	const text = lines.slice(start).join('\n').trimStart();
	let depth = 0;
	let inString = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (inString) {
			if (c === '\\') i++;
			else if (c === '"') inString = false;
		} else if (c === '"') {
			inString = true;
		} else if (c === '{') {
			depth++;
		} else if (c === '}' && --depth === 0) {
			return text.slice(0, i + 1).split('\n');
		}
	}
	// 閉じていなければ（答えが途中で切れた）全部を JSON として渡し、読めない理由を見せる。
	return text.split('\n');
}

// 答えはノートではないので、リストの中のように字下げした（空白かタブの）フェンスも読む。字下げは中身の行から同じ幅だけ落とす。
const OPENING_FENCE = /^([ \t]*)(`{3,}|~{3,})(.*)$/;
const CLOSING_FENCE = /^[ \t]*(`{3,}|~{3,})[ \t]*$/;
const LANGUAGES: Record<string, 'mermaid' | 'json' | 'bare'> = { 'mermaid': 'mermaid', 'mmd': 'mermaid', 'json': 'json', '': 'bare' };

/**
 * info 文字列の最初の語が `kind` の言語（`bare` は言語の無い物）の、中身のある最初のフェンスの中の行。閉じていなければ最後まで。
 * その言語のフェンスが中身の無い物だけなら空（図が無いと知らせる）。その言語のフェンスが無ければ null。
 */
function fencedBlock(lines: readonly string[], kind: 'mermaid' | 'json' | 'bare'): string[] | null {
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
		if (LANGUAGES[open[3]?.trim().split(/\s+/)[0]?.toLowerCase() ?? ''] === kind) {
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
