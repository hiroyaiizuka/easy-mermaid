import { parseMermaid } from './parse';

/** 名前が空のときの名前。後ろに番号を付けて使う。 */
export const FALLBACK_PART_NAME = 'Mermaid part';
/** 名前の UTF-8 のバイト数の上限。ファイル名の上限（多くのファイルシステムで 255 バイト）に `.md` と余裕を残す。 */
export const MAX_PART_NAME_BYTES = 200;

// `\ / : * ? " < > |` はどこかの OS でファイル名に使えず、`# ^ [ ]` はリンクを壊し、`%%` は Obsidian のコメントを開く。
const FORBIDDEN = /[\\/:*?"<>|#^[\]]|%%+/g;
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
	// 予約名は末尾の `.` と空白を落としてから見て、`_` を足した後でバイト数に切る。
	name = trimEnd(name).replace(WINDOWS_RESERVED, (_, base: string, dot: string) => `${base}_${dot}`);
	return trimEnd(cutToBytes(name, MAX_PART_NAME_BYTES)) || null;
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
	return firstFree(FALLBACK_PART_NAME, 1, existing);
}

/** `name` が空いていればそのまま、使われていれば `name 2` から空いている番号を付ける。 */
export function freePartName(name: string, existing: readonly string[]): string {
	return findTakenName(name, existing) === null ? name : firstFree(name, 2, existing);
}

function firstFree(base: string, from: number, existing: readonly string[]): string {
	for (let n = from; ; n++) {
		// 番号を足してもバイト数の上限を超えないよう、名前の方を縮める。
		const suffix = ` ${n}`;
		const name = `${trimEnd(cutToBytes(base, MAX_PART_NAME_BYTES - encoder.encode(suffix).length))}${suffix}`;
		if (findTakenName(name, existing) === null) return name;
	}
}

const FLOWCHART_HEADER = /^\s*(?:flowchart|graph)\b/;
const MERMAID_COMMENT = /^\s*%%/;
// 英数字の id の後ろに形（[..] (..) {..} ((..)) [[..]] [(..)] ([..]) {{..}}）。引用符で囲んだラベルは括弧を含んでよい。
// id の前に英数字が来ないことだけを見て、`A-->B[Label]` の B も拾う。
const NODE_WITH_LABEL = /(?<!\w)\w+(?:\[\[|\[\(|\(\[|\(\(|\{\{|[[({])\s*(?:"([^"]+)"|([^"\])}]+?))\s*(?:\]\]|\)\]|\]\)|\)\)|\}\}|[\])}])/;
const SUBGRAPH = /^\s*subgraph\b/;
// フローチャートのほかに、ノードを 1 行で名付ける図。`participant n1 as 名前`（`as` が無ければ id が名前）と `state "名前" as n1`。
const NAMED_NODES: readonly { header: RegExp; node: RegExp }[] = [
	{ header: /^\s*sequenceDiagram\b/, node: /^\s*(?:participant|actor)\s+(\S+)(?:\s+as\s+(.+?))?\s*$/ },
	{ header: /^\s*stateDiagram(?:-v2)?\b/, node: /^\s*state\s+"([^"]+)"\s+as\s+\S+/ },
];
// 生成した図は、記法を壊す文字を Mermaid の文字参照（`#58;`・`#quot;`）にし、改行を `<br>` にしている（`label.ts`）。名前では元の文字に戻す。
const ENTITY = /#(?:quot|(\d{1,7}));/g;
// ファイル名に書ける文字だけ（サロゲートの半分は書けない）。
const isScalar = (code: number) => code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);
const decodeLabel = (label: string) => label
	.replace(ENTITY, (entity, code?: string) => (code === undefined ? '"' : isScalar(Number(code)) ? String.fromCodePoint(Number(code)) : entity))
	.replace(/<br\s*\/?>/gi, ' ');

/**
 * 最初のノード（マインドマップでは根）のラベルから作った既定の名前。ラベルが空ならその次のノード。
 * GUI が作った図は読み取り（parse.ts）の結果から、手書きの図はフローチャート・シーケンス図・状態遷移図の行から拾う。
 * 名前になるラベルが無いか、読めない図なら null。
 */
export function defaultPartName(source: string): string | null {
	const diagram = parseMermaid(source);
	if (diagram) return firstName(diagram.nodes.map((node) => node.label));
	// Mermaid の frontmatter（`---`〜`---`）と、`%%` で始まるコメント・設定の行は飛ばす。
	const lines = withoutFrontmatter(source.split('\n')).filter((line) => line.trim() && !MERMAID_COMMENT.test(line));
	const [first = '', ...rest] = lines;
	// `graph LR; A[Hello] --> B` のように、1 行目の `;` の後ろにも図が続くことがある。
	const [header = '', ...sameLine] = first.split(';');
	const named = NAMED_NODES.find((diagram) => diagram.header.test(first));
	if (!named && !FLOWCHART_HEADER.test(header)) return null;
	for (const line of named ? rest : [sameLine.join(';'), ...rest]) {
		if (!named && SUBGRAPH.test(line)) continue;
		const match = line.match(named?.node ?? NODE_WITH_LABEL);
		const label = named ? (match?.[2] ?? match?.[1]) : (match?.[1] ?? match?.[2]);
		const name = label === undefined ? null : toPartName(decodeLabel(label));
		if (name) return name;
	}
	return null;
}

function firstName(labels: readonly string[]): string | null {
	for (const label of labels) {
		const name = toPartName(label);
		if (name) return name;
	}
	return null;
}

function withoutFrontmatter(lines: string[]): string[] {
	const first = lines.findIndex((line) => line.trim());
	if (lines[first]?.trim() !== '---') return lines;
	const end = lines.findIndex((line, i) => i > first && line.trim() === '---');
	return end === -1 ? lines : lines.slice(end + 1);
}
