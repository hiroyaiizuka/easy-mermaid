/** 名前が空のときの名前。後ろに番号を付けて使う。 */
export const FALLBACK_PART_NAME = 'Mermaid part';
/** 名前の UTF-8 のバイト数の上限。ファイル名の上限（多くのファイルシステムで 255 バイト）に `.md` と余裕を残す。 */
export const MAX_PART_NAME_BYTES = 200;

// `\ / : * ? " < > |` はどこかの OS でファイル名に使えず、`# ^ [ ]` はリンクを壊す。
const FORBIDDEN = /[\\/:*?"<>|#^[\]]/g;
const CONTROL = /\p{Cc}/gu;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

/** 入力された名前を、ノートのファイル名に使える形に直す。使える文字が残らなければ null。 */
export function toPartName(input: string): string | null {
	let name = input
		.normalize('NFC')
		.replace(/\s+/g, ' ')
		.replace(CONTROL, '')
		.replace(FORBIDDEN, '-')
		.replace(/^[\s.]+/, '');
	name = trimEnd(cutToBytes(name, MAX_PART_NAME_BYTES));
	if (!name) return null;
	return name.replace(WINDOWS_RESERVED, (_, base: string, dot: string) => `${base}_${dot}`);
}

const encoder = new TextEncoder();

function cutToBytes(text: string, limit: number): string {
	let cut = '';
	let size = 0;
	for (const char of text) {
		size += encoder.encode(char).length;
		if (size > limit) break;
		cut += char;
	}
	return cut;
}

function trimEnd(name: string): string {
	return name.replace(/[\s.]+$/, '');
}

/** `existing`（部品フォルダのファイル名）のうち、大文字と小文字を区別せずに `name` と同じ名前のノート。 */
export function findTakenName(name: string, existing: readonly string[]): string | null {
	const wanted = `${name}.md`.normalize('NFC').toLowerCase();
	return existing.find((file) => file.normalize('NFC').toLowerCase() === wanted) ?? null;
}

/** `existing` にまだ無い最初の番号を付けた `Mermaid part N`。 */
export function numberedPartName(existing: readonly string[]): string {
	for (let n = 1; ; n++) {
		const name = `${FALLBACK_PART_NAME} ${n}`;
		if (findTakenName(name, existing) === null) return name;
	}
}

const FLOWCHART_HEADER = /^\s*(?:flowchart|graph)\b/;
// 英数字の id の後ろに形（[..] (..) {..} ((..)) [[..]] [(..)] ([..]) {{..}}）。ラベルは引用符で囲んでもよい。
// id の前に英数字が来ないことだけを見て、`A-->B[Label]` の B も拾う。
const NODE_WITH_LABEL = /(?<!\w)\w+(?:\[\[|\[\(|\(\[|\(\(|\{\{|[[({])\s*"?([^"\])}]+?)"?\s*(?:\]\]|\)\]|\]\)|\)\)|\}\}|[\])}])/;

/** フローチャートの最初のノードのラベルから作った既定の名前。ラベルが無いか、フローチャートでなければ null。 */
export function defaultPartName(source: string): string | null {
	const [header = '', ...body] = source.split('\n');
	if (!FLOWCHART_HEADER.test(header)) return null;
	for (const line of body) {
		const label = line.match(NODE_WITH_LABEL)?.[1];
		const name = label === undefined ? null : toPartName(label);
		if (name) return name;
	}
	return null;
}
