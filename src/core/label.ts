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

/** 引用符で囲めない所（シーケンス図の参加者名とメッセージ、状態遷移図の遷移のラベル）に書く文字。 */
export function escapeText(label: string): string {
	return label
		.replace(/["#;%&<>[\]{}|`]/g, (c) => ENTITIES[c] ?? c)
		.replace(/\r?\n/g, '<br>');
}

export function quoteLabel(label: string): string {
	return `"${escapeText(label)}"`;
}
