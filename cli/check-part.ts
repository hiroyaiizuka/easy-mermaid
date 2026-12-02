import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
	checkPartLocation, checkPartName, checkPartNote, checkVersion, diagramFindings, exitCodeOf, type Finding, type OpenedDiagram,
} from '../src/core/part-check';
import { isObject } from '../src/core/json';
import { readPartsFolder, resolveFolder } from '../src/core/parts-folder';
import { receiveDiagram } from '../src/core/receive';

// 検証コマンドのファイルの読み書きと引数。判定は src/core/part-check.ts。起動は scripts/check-part.mjs。

/** Obsidian の既定の設定フォルダ。Vault の外から読むので Vault#configDir は無く、--config-dir で変える。 */
const DEFAULT_CONFIG_DIR = '.obsidian';

const USAGE = [
	'node scripts/check-part.mjs <part-note.md> [--vault <vault>]',
	'node scripts/check-part.mjs --stdin [--target <planned-path.md>] [--vault <vault>] < diagram',
	'node scripts/check-part.mjs --target <planned-path.md> [--vault <vault>]',
	'node scripts/check-part.mjs --vault <vault>',
	'Add --config-dir <folder> with --vault when the vault keeps its settings in another folder.',
].join('\n');

/** 最後に 1 つ出す JSON。 */
export interface Report {
	ok: boolean;
	exit: number;
	type?: string;
	mermaid?: string;
	partsFolder?: string;
	partsFolderSource?: 'settings' | 'default';
	installedVersion?: string | null;
	cloneVersion?: string;
	suggestedName?: string;
	problems: Finding[];
}

/** 標準入力を読む形か（引数が正しいときだけ。誤っていれば、読まずに引数の誤りを返す）。 */
export function wantsStdin(argv: readonly string[]): boolean {
	const args = readArgs(argv);
	return !('message' in args) && args.stdin;
}

export function checkPart(argv: readonly string[], repoRoot: string, readStdin: () => string): Report {
	try {
		return run(argv, repoRoot, readStdin);
	} catch (error) {
		return finish({}, [{ kind: 'internal', message: `check-part stopped on an unexpected error. Do not change the diagram; tell the user. ${messageOf(error)}` }]);
	}
}

function run(argv: readonly string[], repoRoot: string, readStdin: () => string): Report {
	const args = readArgs(argv);
	if ('message' in args) return finish({}, [args]);
	const clone = readJson(path.join(repoRoot, 'manifest.json')) as { id: string; version: string };
	const report: Omit<Report, 'ok' | 'exit' | 'problems'> = {};
	const findings: Finding[] = [];
	// どれかで誤りが見つかっても、ほかの確かめも続けて、理由を全部返す。
	let partsFolder: string | null = null;
	let vault: string | null = null;
	if (args.vault !== undefined) {
		vault = onDisk(path.resolve(args.vault));
		const read = readVault(vault, args.configDir, clone);
		findings.push(...read.findings);
		report.cloneVersion = clone.version;
		if (read.folder) {
			partsFolder = read.folder.partsFolder;
			Object.assign(report, { partsFolder, partsFolderSource: read.folder.source });
		}
		if (read.installed !== undefined) {
			report.installedVersion = read.installed;
			findings.push(...checkVersion(read.installed, clone.version));
		}
	}
	const place = (file: string, siblings: string[]) => {
		const name = checkPartName(path.basename(file), siblings);
		findings.push(...name.findings);
		if (name.suggestedName !== undefined) report.suggestedName = name.suggestedName;
		if (vault !== null && partsFolder !== null) findings.push(...checkPartLocation(toVaultPath(vault, file, args.vault ?? ''), partsFolder));
	};
	const opened = (diagram: OpenedDiagram | null) => {
		if (diagram) Object.assign(report, diagram);
	};
	if (args.note !== undefined) {
		const file = path.resolve(args.note);
		if (isFile(file)) {
			const checked = checkPartNote(fs.readFileSync(file, 'utf8'));
			findings.push(...checked.findings);
			opened(checked.diagram);
			place(file, siblingsOf(file, { exceptItself: true }));
		} else {
			findings.push({ kind: 'input', message: `There is no file at ${file}.` });
		}
	}
	if (args.stdin) {
		const input = readStdin();
		const reception = input.replace(/^\uFEFF/, '').trim() === '' ? null : receiveDiagram(input);
		if (!reception) findings.push({ kind: 'input', message: 'Nothing came on stdin. Pipe the Mermaid text or Diagram JSON in.' });
		else if (reception.status === 'unreadable') findings.push({ kind: 'input', message: reception.message });
		else if (reception.status === 'refused') findings.push(...diagramFindings(reception.problems));
		else opened({ type: reception.diagram.type, mermaid: reception.source });
	}
	if (args.target !== undefined) {
		const file = path.resolve(args.target);
		// 置く予定のパスに物があれば、それも同じ名前（上書きになる）。
		place(file, siblingsOf(file, { exceptItself: false }));
	}
	return finish(report, findings);
}

interface Args {
	note?: string;
	stdin: boolean;
	target?: string;
	vault?: string;
	configDir: string;
}

function readArgs(argv: readonly string[]): Args | Finding {
	const usage = (why: string): Finding => ({ kind: 'input', message: `${why}\nUsage:\n${USAGE}` });
	let parsed;
	try {
		parsed = parseArgs({
			args: [...argv],
			allowPositionals: true,
			options: {
				'stdin': { type: 'boolean', default: false },
				'target': { type: 'string' },
				'vault': { type: 'string' },
				'config-dir': { type: 'string' },
			},
		});
	} catch (error) {
		return usage(messageOf(error));
	}
	const { values, positionals } = parsed;
	if (positionals.length > 1) return usage('Pass one part note at a time.');
	const [note] = positionals;
	if (note !== undefined && (values.stdin || values.target !== undefined)) return usage('Check a part note on its own, or a diagram from stdin with --stdin and --target, not both.');
	if (note === undefined && !values.stdin && values.target === undefined && values.vault === undefined) return usage('Nothing to check.');
	if (values['config-dir'] !== undefined && values.vault === undefined) return usage('--config-dir goes with --vault.');
	return { note, stdin: values.stdin, target: values.target, vault: values.vault, configDir: values['config-dir'] ?? DEFAULT_CONFIG_DIR };
}

interface VaultRead {
	/** 読めなかった（Vault でない）ときは無い。 */
	folder?: { partsFolder: string; source: 'settings' | 'default' };
	/** 入っている版。入っていなければ null、manifest が読めなければ無い（理由は findings）。 */
	installed?: string | null;
	findings: Finding[];
}

/** プラグインと同じ読み方の部品フォルダと、入っている版。読めない物があっても、読める物は全部読む。 */
function readVault(vault: string, configDir: string, clone: { id: string }): VaultRead {
	if (!isFolder(vault)) return { findings: [{ kind: 'input', message: `--vault ${vault} is not a folder.` }] };
	const config = path.join(vault, configDir);
	if (!isFolder(config)) {
		return { findings: [{ kind: 'input', message: `${config} is not there. Is ${vault} an Obsidian vault? Pass --config-dir if the vault uses another settings folder.` }] };
	}
	const read: VaultRead = { findings: [] };
	const plugin = pluginFolder(path.join(config, 'plugins'), clone.id);
	const manifest = path.join(plugin, 'manifest.json');
	if (isFile(manifest)) {
		const version = readOrNull(manifest)?.version;
		if (typeof version === 'string' && /^\d+\.\d+\.\d+/.test(version)) read.installed = version;
		else read.findings.push({ kind: 'version', message: `${manifest} has no version Easy Mermaid can read. Ask the user to reinstall the plugin.` });
	} else {
		read.installed = null;
	}
	const dataFile = path.join(plugin, 'data.json');
	let stored: unknown;
	if (isFile(dataFile)) {
		let data: unknown;
		try {
			data = readJson(dataFile);
		} catch {
			// 利用者の設定が読めないので、部品フォルダを推して返さない。直すのは利用者（入っているプラグインの状態）。
			read.findings.push({ kind: 'version', message: `${dataFile} is not valid JSON, so the Parts folder setting cannot be read, and whether the note is in the parts folder is not checked. Ask the user to open the Easy Mermaid settings and set Parts folder again.` });
			return read;
		}
		// オブジェクトでなければ、プラグイン（parseSettings）と同じく設定が無いのと同じ。
		stored = isObject(data) ? data.partsFolder : undefined;
	}
	const { folder, source } = readPartsFolder(stored);
	read.folder = { partsFolder: resolveFolder(folder, (parent) => subfolders(path.join(vault, ...parent.split('/').filter(Boolean)))), source };
	return read;
}

/** プラグインのフォルダ。Obsidian はフォルダの名前でなく manifest の id で読むので、id の名前のフォルダが無ければ探す。 */
function pluginFolder(plugins: string, id: string): string {
	const named = path.join(plugins, id);
	if (isFile(path.join(named, 'manifest.json')) || !isFolder(plugins)) return named;
	const found = fs.readdirSync(plugins)
		.map((name) => path.join(plugins, name))
		.find((folder) => readOrNull(path.join(folder, 'manifest.json'))?.id === id);
	return found ?? named;
}

/** JSON のオブジェクトとして読む。無い・読めない・オブジェクトでないなら null。 */
function readOrNull(file: string): Record<string, unknown> | null {
	try {
		const value = readJson(file);
		return isObject(value) ? value : null;
	} catch {
		return null;
	}
}

/** 同じフォルダのファイルの名前。確かめるノート自身は、名前の文字ではなく同じファイルかどうかで除く。 */
function siblingsOf(file: string, { exceptItself }: { exceptItself: boolean }): string[] {
	const folder = path.dirname(file);
	if (!isFolder(folder)) return [];
	const self = exceptItself ? statOrNull(file) : null;
	const fold = (name: string) => name.normalize('NFC').toLowerCase();
	const own = fold(path.basename(file));
	return fs.readdirSync(folder).filter((name) => {
		// 自分でありうるのは、大文字と小文字を区別せずに同じ名前の物だけ。壊れたリンクなど、読めない物は自分ではない。
		if (!self || fold(name) !== own) return true;
		const other = statOrNull(path.join(folder, name));
		return other === null || other.ino !== self.ino || other.dev !== self.dev;
	});
}

/** ino は bigint で比べる（Windows のファイルの番号は 2^53 を超え、number では丸まる）。 */
function statOrNull(file: string): fs.BigIntStats | null {
	try {
		return fs.statSync(file, { bigint: true, throwIfNoEntry: false }) ?? null;
	} catch {
		return null;
	}
}

/**
 * ディスクにある綴りのパス（リンクをたどり、大文字と小文字はディスクの綴り）。まだ無い所は、有る所までをそろえて残りを足す。
 * Vault とノートを同じ綴りで比べるため（macOS の `/tmp` と `/private/tmp`、`mermaid/` と `Mermaid/`）。
 */
function onDisk(file: string): string {
	const rest: string[] = [];
	let existing = file;
	while (statOrNull(existing) === null) {
		const parent = path.dirname(existing);
		if (parent === existing) return file;
		rest.unshift(path.basename(existing));
		existing = parent;
	}
	return path.join(fs.realpathSync.native(existing), ...rest);
}

/** 直下のフォルダの名前（フォルダへのリンクも、Obsidian はフォルダとして読む）。 */
function subfolders(folder: string): string[] {
	if (!isFolder(folder)) return [];
	return fs.readdirSync(folder).filter((name) => isFolder(path.join(folder, name)));
}

/**
 * Vault の中のパス（`/` 区切り）。フォルダの綴りは、ディスクにあればディスクの綴りにそろえる（macOS で `mermaid/` と書いても `Mermaid/` なら同じフォルダ）。
 * Vault の中のリンクはたどらずに Vault の中として読み、Vault そのものの別名（macOS の `/tmp` と `/private/tmp`）だけをそろえる。
 */
function toVaultPath(vault: string, file: string, given: string): string {
	const inside = [path.resolve(given), vault]
		.map((root) => path.relative(root, file))
		.find((relative) => !relative.startsWith('..') && !path.isAbsolute(relative))
		?? path.relative(vault, onDisk(file));
	const segments = inside.split(path.sep);
	const name = segments.pop() ?? '';
	if (segments[0] === '..' || path.isAbsolute(inside)) return [...segments, name].join('/');
	// resolveFolder（設定の読み方。いつも大文字と小文字を区別しない）とは違い、ディスクが同じフォルダと読むときだけ綴りをそろえる。
	// 置く予定のパスはまだ無いことがあり、大文字と小文字を区別するディスクでは `mermaid/` に書くと別のフォルダができるため。
	const spelled: string[] = [];
	for (const segment of segments) {
		const parent = path.join(vault, ...spelled);
		const names = isFolder(parent) ? fs.readdirSync(parent) : [];
		const same = names.find((other) => other.normalize('NFC') === segment.normalize('NFC'))
			// 大文字と小文字を区別しないディスクでだけ、綴りの違う名前が同じフォルダになる（そのときは渡したパスにフォルダがある）。
			?? (isFolder(path.join(parent, segment)) ? names.find((other) => other.normalize('NFC').toLowerCase() === segment.normalize('NFC').toLowerCase()) : undefined);
		spelled.push(same ?? segment);
	}
	return [...spelled, name].join('/');
}

function finish(report: Omit<Report, 'ok' | 'exit' | 'problems'>, problems: Finding[]): Report {
	const exit = exitCodeOf(problems);
	return { ok: exit === 0, exit, ...report, problems };
}

function readJson(file: string): unknown {
	return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function isFile(file: string): boolean {
	return statOrNull(file)?.isFile() ?? false;
}

function isFolder(folder: string): boolean {
	return statOrNull(folder)?.isDirectory() ?? false;
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
