import { isDrawingName } from './excalidraw';
import { locateFirstMermaidBlock } from './mermaid-block';
import { type Problem, readMermaid } from './parse';
import { findTakenName, freePartName, numberedPartName, toPartName } from './part-name';

// 検証コマンド（scripts/check-part.mjs）の判定。ファイルを読むのは呼ぶ側（cli/check-part.ts）で、ここは読んだ物だけを見る。

/**
 * 何の誤りか。直す物が違う。
 * - `input`：渡し方（引数・ファイルが無い・JSON として読めない）。
 * - `diagram`：図が GUI の形でない。
 * - `note`：ノートの形・名前・置き場。
 * - `version`：Vault に入っているプラグインと clone の版が違う。
 * - `internal`：検証コマンドの故障。
 */
export type FindingKind = 'input' | 'diagram' | 'note' | 'version' | 'internal';

export interface Finding extends Problem {
	kind: FindingKind;
}

export const EXIT_CODES: Record<FindingKind | 'ok', number> = { ok: 0, diagram: 1, input: 2, note: 3, version: 4, internal: 70 };

/** 重なったら先に当たった物で終わる。版は判定そのものが入っている GUI とずれうるので、図より先。 */
const PRECEDENCE: readonly FindingKind[] = ['internal', 'input', 'version', 'diagram', 'note'];

export function exitCodeOf(findings: readonly Finding[]): number {
	const kind = PRECEDENCE.find((candidate) => findings.some((finding) => finding.kind === candidate));
	return EXIT_CODES[kind ?? 'ok'];
}

export function diagramFindings(problems: readonly Problem[]): Finding[] {
	return problems.map((problem) => ({ kind: 'diagram', ...problem }));
}

const note = (message: string): Finding => ({ kind: 'note', message });

/** GUI で開けた図。`mermaid` は部品ノートのブロックに書く本文。 */
export interface OpenedDiagram {
	type: string;
	mermaid: string;
}

/**
 * 部品ノートの中身。本文（frontmatter の後）が ```mermaid ブロック 1 つだけ（`toPartNoteBody` が書く形）かを見て、
 * 最初の ```mermaid ブロックが読めれば、ノートの形が違っても中身を図として確かめる（行はノートの行で返す）。
 */
export function checkPartNote(text: string): { findings: Finding[]; diagram: OpenedDiagram | null } {
	const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
	const opens = lines[0]?.trimEnd() === '---';
	const close = opens ? lines.findIndex((line, i) => i > 0 && line.trimEnd() === '---') : -1;
	const findings: Finding[] = [];
	if (opens && close === -1) findings.push(note('The frontmatter on line 1 has no closing --- line. Add one after the frontmatter.'));
	// プラグインは metadataCache が読んだ frontmatter のキーで見る。YAML の引用符で囲んだキーも同じキー。
	if (close > 0 && lines.slice(1, close).some((line) => /^(["']?)excalidraw-plugin\1\s*:/.test(line))) {
		findings.push(note('The frontmatter has "excalidraw-plugin", so the parts list skips this note as an Excalidraw drawing. Remove it.'));
	}
	const located = locateFirstMermaidBlock(text);
	if (!located) {
		findings.push(note('The note has no closed ```mermaid block. A part note holds one ```mermaid block.'));
		return { findings, diagram: null };
	}
	if (!(opens && close === -1) && lines.slice(close + 1).join('\n').trim() !== located.block.trim()) {
		findings.push(note('The note must hold only one ```mermaid block after any frontmatter. Remove the other text, the second block, or the %% around the block.'));
	}
	// ブロックの本文の 1 行目は、開くフェンスの次の行（ノートの行は 1 始まり）。
	const reading = readMermaid(located.source, located.start + 2);
	if (!reading.ok) return { findings: [...findings, ...diagramFindings(reading.problems)], diagram: null };
	return { findings, diagram: { type: reading.diagram.type, mermaid: reading.source } };
}

/**
 * 部品ノートのファイル名（`<名前>.md`）が、切り出しの名前の規則のままで、同じフォルダの名前とぶつからないか。
 * `siblings` は同じフォルダのファイルの名前（確かめるノート自身は除いておく）。直すなら `suggestedName` を返す。
 */
export function checkPartName(fileName: string, siblings: readonly string[]): { findings: Finding[]; suggestedName?: string } {
	if (!fileName.endsWith('.md')) return { findings: [note(`"${fileName}" does not end in .md. A part note is a Markdown note.`)] };
	const base = fileName.slice(0, -'.md'.length).normalize('NFC');
	const findings: Finding[] = [];
	let wanted = base;
	if (isDrawingName(fileName)) {
		findings.push(note(`"${fileName}" ends in .excalidraw.md, so the parts list skips it as an Excalidraw drawing.`));
		wanted = base.slice(0, -'.excalidraw'.length);
	}
	const cleaned = toPartName(wanted);
	if (cleaned === null) findings.push(note(`"${base}" has no characters a part name can use.`));
	else if (cleaned !== wanted) findings.push(note(`"${base}" is not a name Extract Mermaid block to note would write. Use "${cleaned}".`));
	let name = cleaned ?? numberedPartName(siblings);
	const taken = findTakenName(name, siblings);
	if (taken !== null) {
		findings.push(note(`"${taken}" is already in this folder (names are compared without case). Do not overwrite it. Pick another name.`));
		name = freePartName(name, siblings);
	}
	return findings.length > 0 ? { findings, suggestedName: name } : { findings };
}

/** Vault の中のパス（`/` 区切り）が、部品フォルダ（とその下）の中か。フォルダの綴りは、NFC にそろえた上でぴったり同じことを求める。 */
export function checkPartLocation(vaultPath: string, partsFolder: string): Finding[] {
	// path.relative は、Windows で別のドライブなら `D:/…` のような絶対パスを返す。
	if (vaultPath.startsWith('../') || vaultPath === '..' || vaultPath.startsWith('/') || /^[A-Za-z]:\//.test(vaultPath)) {
		return [note('The note is outside the vault. Put it in the parts folder.')];
	}
	const folders = vaultPath.split('/').slice(0, -1);
	if (folders.some((name) => name.startsWith('.'))) {
		return [note('The note is in a folder whose name starts with ".". Obsidian does not list such folders, so the part would not show. Use a folder without a leading ".".')];
	}
	const folder = folders.join('/').normalize('NFC');
	const parts = partsFolder.normalize('NFC');
	if (folder === parts || folder.startsWith(`${parts}/`)) return [];
	return [note(`The note is not in the parts folder "${partsFolder}" (spelled exactly so) or a folder under it.`)];
}

/** Vault に入っているプラグインの版（無ければ null）が、clone の版と同じか。 */
export function checkVersion(installed: string | null, clone: string): Finding[] {
	if (installed === null) {
		return [{ kind: 'version', message: 'Easy Mermaid is not installed in this vault. Ask the user to install it.' }];
	}
	if (installed === clone) return [];
	return [{
		kind: 'version',
		message: `The vault has Easy Mermaid ${installed}, but this clone is ${clone}. Ask the user to update the plugin, or check out the tag ${installed} in the clone (check-part comes with 0.3.0 and later).`,
	}];
}
