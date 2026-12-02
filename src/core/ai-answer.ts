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
	if (found.from === 'none' || found.text === '') return { kind: 'invalid', reasons: [NO_DIAGRAM] };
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
 * 開いたときに clipboard から欄に入れる文：取り出した図だけ（clipboard のほかの文は見せない）。AI の答えらしくなければ null（パスワードや鍵などを見せない）。
 * 答えらしい物は、```mermaid のブロックか Mermaid の図の種類の頭の行で始まる物、または `type` が図の種類の id の Diagram JSON（```json の中でも）。
 */
export function answerToPrefill(text: string): string | null {
	if (text.length > PREFILL_LIMIT) return null;
	const found = locateAnswer(text);
	if (found.text === '' || found.from === 'prompt' || found.from === 'none') return null;
	return found.from === 'mermaid' || found.from === 'unfenced' || startsWithHeader(found.text) || isDiagramJson(found.text) ? found.text : null;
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

/** Mermaid の図の種類の頭の行（GUI が書く 4 種と、AI がよく書くほかの種類・手書きの形）。行の全体で合わせる（`graph: token=…` は合わない）。 */
const MERMAID_HEADER = /^(?:(?:flowchart|graph)(?:[ \t]+(?:TB|TD|BT|RL|LR)(?:[ \t;].*)?|[ \t]*;.*)?|sequenceDiagram|stateDiagram(?:-v2)?|mindmap|classDiagram(?:-v2)?|erDiagram|gantt|journey|gitGraph(?:[ \t]+(?:LR|TB|BT):?)?|timeline|quadrantChart|requirementDiagram|kanban|zenuml|(?:xychart|sankey|block|packet|architecture|radar|treemap)(?:-beta)?(?:[ \t]+[a-z]+)?|[a-z]+-beta(?:[ \t]+[a-z]+)?|C4(?:Context|Container|Component|Dynamic|Deployment)|pie(?:[ \t]+(?:showData|title[ \t].*))?)$/;

function startsWithHeader(text: string): boolean {
	return MERMAID_HEADER.test(text.split('\n')[0]?.trim() ?? '');
}

/**
 * AI の答えから図だけを取り出す。フェンスと前後の説明文は落とす。
 * 中身のある最初の ```mermaid（か ```mmd）ブロック（閉じていなければ最後まで）、無ければ ```json ブロック、無ければ言語の無い ``` ブロックの中身。
 * 言語の違うフェンスでも、中身が Mermaid の頭の行で始まれば、その中身。
 * フェンスが無ければ、前の説明文を落として、図の始まりの行（Mermaid の頭の行・`%%` の行・frontmatter の `---`）から最後まで、
 * か、`{` の行から対になる `}` まで（JSON として読める物）。図の終わりは推さない（後ろに説明文があれば、Preview only のコードと描画に見える）。
 * どちらも無ければ図は無い（説明文だけ。AI が断った答えなど）。
 */
export function extractAnswer(text: string): string {
	return locateAnswer(text).text;
}

type Located = { from: 'mermaid' | 'json' | 'bare' | 'unfencedJson' | 'unfenced' | 'prompt' | 'none'; text: string };

function locateAnswer(text: string): Located {
	let lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
	// 依頼文ごと貼られたら、依頼文の最後の行（利用者が欲しい図を書く行）より後ろだけを答えとして読む（依頼文の見本を答えにしない）。
	const request = PROMPT_REQUEST.trim();
	let last = lines.length - 1;
	while (last >= 0 && !(lines[last] ?? '').includes(request)) last--;
	if (last !== -1) {
		lines = lines.slice(last + 1);
		// 依頼文の後ろに何も無ければ、AI の答えではなく依頼文が貼られた。
		if (lines.every((line) => line.trim() === '')) return { from: 'prompt', text: '' };
	}
	const fenced = fencedAnswer(lines);
	if (fenced) return fenced;
	// ````markdown のような別の言語のフェンスで包んだ答えは、その中のフェンスを読む。
	let inner: Located | null = null;
	fencedBlock(lines, (language, body) => !LANGUAGES.has(language) && (inner = fencedAnswer(body)) !== null);
	if (inner) return inner;
	// フェンスが無ければ、前の説明文を落とす。`{` の行が先に来ても、JSON として読めなければ図の方を取る（`{Note: …}` のような文）。
	const header = lines.findIndex((line) => MERMAID_HEADER.test(line.trim()));
	const start = header === -1 ? -1 : diagramStart(lines, header);
	const brace = lines.findIndex((line) => line.trimStart().startsWith('{'));
	if (brace !== -1 && (start === -1 || brace < start)) {
		const json = tidy(unfencedJson(lines.slice(brace)));
		// 読めない JSON は、JSON らしく始まる（`{"…` か `{` だけの行）ときだけ JSON として理由を見せる（文の中の `{…}` は図ではない）。
		if (parses(json) || (start === -1 && /^\{\s*(?:"|$)/m.test(json.split('\n')[0] ?? ''))) return { from: 'unfencedJson', text: json };
	}
	if (start !== -1) return { from: 'unfenced', text: tidy(lines.slice(start)) };
	// 図の無い説明文だけ。依頼文の後ろなら、依頼文が（欲しい図を書いた行ごと）貼られた。
	return { from: last !== -1 ? 'prompt' : 'none', text: '' };
}

/** フェンスの中の答え：中身のある最初の ```mermaid、```json、言語の無い ```、言語の違うフェンスで中身が Mermaid の頭の行で始まる物、の順。 */
function fencedAnswer(lines: readonly string[]): Located | null {
	for (const from of ['mermaid', 'json', 'bare'] as const) {
		const block = fencedBlock(lines, (language) => LANGUAGES.get(language) === from);
		if (!block || block.length === 0) continue;
		const text = tidy(block);
		// ```json と書いてあっても中身が Mermaid なら、Mermaid として読む（AI がフェンスの言語を誤った）。
		return { from: from === 'json' && startsWithHeader(text) ? 'bare' : from, text };
	}
	const other = fencedBlock(lines, (language, body) => !LANGUAGES.has(language) && startsWithHeader(tidy(body)));
	return other && other.length > 0 ? { from: 'bare', text: tidy(other) } : null;
}

/** 頭の行のすぐ上に続く `%%` の行（複数行の `%%{init: …}%%` も）と frontmatter（`---` で挟んだ行）も図に含める。離れた行は含めない。 */
function diagramStart(lines: readonly string[], header: number): number {
	const back = (from: number, isOpen: (line: string) => boolean) => {
		let open = from;
		while (open >= 0 && !isOpen((lines[open] ?? '').trim())) open--;
		return open;
	};
	let start = header;
	for (;;) {
		const above = (lines[start - 1] ?? '').trim();
		const open = above.startsWith('%%')
			? start - 1
			: above.endsWith('}%%')
				? back(start - 1, (line) => line.startsWith('%%{'))
				: above === '---' && start > 1
					? back(start - 2, (line) => line === '---')
					: -1;
		if (open < 0) return start;
		start = open;
	}
}

function parses(json: string): boolean {
	try {
		JSON.parse(json);
		return true;
	} catch {
		return false;
	}
}

/** 前後の空行は落とす。最初の行の字下げは残す（受け口が、GUI の形でないと断れるように）。 */
function tidy(lines: readonly string[]): string {
	return lines.join('\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd();
}

/** `{` で始まる行からの JSON：最初の `{` から、対になる `}` まで（文字列の中の括弧は数えない。後ろの説明文を落とす）。 */
function unfencedJson(lines: readonly string[]): string[] {
	const text = lines.join('\n').trimStart();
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
const LANGUAGES = new Map<string, 'mermaid' | 'json' | 'bare'>([['mermaid', 'mermaid'], ['mmd', 'mermaid'], ['json', 'json'], ['', 'bare']]);

/**
 * info 文字列の最初の語（小文字にした言語）と中身が `accepts` に合う、中身のある最初のフェンスの中の行。閉じていなければ最後まで。
 * 合うフェンスが中身の無い物だけなら空（図が無いと知らせる）。合うフェンスが無ければ null。
 */
function fencedBlock(lines: readonly string[], accepts: (language: string, body: readonly string[]) => boolean): string[] | null {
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
		if (accepts(open[3]?.trim().split(/\s+/)[0]?.toLowerCase() ?? '', body)) {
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
