// Mermaid の文字参照（`#数字;`）で、記法やノートのコードブロックを壊しうる文字を逃がす。
// `#` 自体も逃がすので、利用者が打った `#quot;` は文字のまま出る。
const ENTITIES: Record<string, string> = {
	'"': '#quot;',
	'#': '#35;',
	';': '#59;',
	'%': '#37;',
	'&': '#38;',
	'<': '#60;',
	'>': '#62;',
	'[': '#91;',
	']': '#93;',
	'{': '#123;',
	'}': '#125;',
	'|': '#124;',
	'`': '#96;',
};

/** 逃がす文字と書く文字参照（説明書と AI への依頼文が、この表から逃がし方を書く）。 */
export const LABEL_ESCAPES: readonly (readonly [string, string])[] = Object.entries(ENTITIES);

/** 引用符で囲まない所でだけ逃がす `:`。 */
export const COLON_ESCAPE = '#58;';

function escapeEntities(label: string): string {
	return label
		.replace(/["#;%&<>[\]{}|`]/g, (c) => ENTITIES[c] ?? c)
		.replace(/\r?\n/g, '<br>');
}

/**
 * 引用符で囲めない所（シーケンス図の参加者名とメッセージ、状態遷移図の遷移のラベル）に書く文字。
 * 上流の Mermaid の状態遷移図は `:` でラベルを切るので、`:` も逃がす。
 */
export function escapeText(label: string): string {
	return escapeEntities(label).replace(/:/g, COLON_ESCAPE);
}

export function quoteLabel(label: string): string {
	return `"${escapeEntities(label)}"`;
}

/** 引用符で囲まない名前やラベルが空のときに書く、空白の文字参照（シーケンス図の参加者名と、状態遷移図の状態名）。 */
export const BLANK = '#32;';

// 生成が出す文字参照（`#quot;` と `#数字;`）と、改行の `<br>`。
const ESCAPED = /#(?:quot|(\d{1,7}));|<br>/g;
const isScalar = (code: number) => code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);

/** escapeText・quoteLabel の逃がしを戻す。文字にならない参照はそのまま残す（生成し直すと食い違うので、読み取りが断る）。 */
export function unescapeText(text: string): string {
	return text.replace(ESCAPED, (match, code?: string) => {
		if (match === '<br>') return '\n';
		if (code === undefined) return '"';
		return isScalar(Number(code)) ? String.fromCodePoint(Number(code)) : match;
	});
}

/** escapeText(label.trim()) の逆。書くときに trim するので、戻した物も trim する（空白の文字参照だけなら空）。 */
export function unescapeTrimmed(text: string): string {
	return unescapeText(text).trim();
}
