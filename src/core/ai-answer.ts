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
	const answer = extractAnswer(text);
	if (answer === '') return { kind: 'empty' };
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

const OPENING_FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const CLOSING_FENCE = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;

/**
 * AI の答えから図だけを取り出す。フェンスと前後の説明文は落とす。
 * 最初の ```mermaid ブロックの中身（閉じていなければ最後まで）、無ければ最初の ```json ブロックの中身、どちらも無ければ全体。
 */
export function extractAnswer(text: string): string {
	const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
	const fenced = fencedBlock(lines, 'mermaid') ?? fencedBlock(lines, 'json');
	// 前後の空行は落とす。最初の行の字下げは残す（受け口が、GUI の形でないと断れるように）。
	return (fenced ?? lines).join('\n').replace(/^(?:[ \t]*\n)+/, '').trimEnd();
}

/** info 文字列の最初の語が `language` の、最初のフェンスの中の行。閉じていなければ最後まで。 */
function fencedBlock(lines: readonly string[], language: string): string[] | null {
	const start = lines.findIndex((line) => line.match(OPENING_FENCE)?.[2]?.trim().split(/\s+/)[0]?.toLowerCase() === language);
	if (start === -1) return null;
	const open = lines[start]?.match(OPENING_FENCE)?.[1] ?? '```';
	const end = lines.findIndex((line, i) => {
		const close = i > start ? line.match(CLOSING_FENCE)?.[1] : undefined;
		return close !== undefined && close[0] === open[0] && close.length >= open.length;
	});
	return lines.slice(start + 1, end === -1 ? undefined : end);
}

/** 理由を、最初の `limit` 件と残りの件数にする（モーダルに小さく出す）。 */
export function shortReasons(reasons: readonly string[], limit = 3): string[] {
	const shown = reasons.slice(0, limit);
	const more = reasons.length - shown.length;
	return more > 0 ? [...shown, `…and ${more} more.`] : shown;
}
