import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// エージェントが Node で動かす scripts/check-part.mjs を、子プロセスで呼んで終わりの番号と JSON を見る。

/** Obsidian の既定の設定フォルダ（テストは Vault をディスクに組む）。 */
const CONFIG = '.obsidian';
const SCRIPT = fileURLToPath(new URL('../scripts/check-part.mjs', import.meta.url));
const CLONE_VERSION = (JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8')) as { version: string }).version;
const MERMAID = 'flowchart LR\n    n1["Start"]\n    n2["Done"]\n    n1 --> n2';
const PART = `\`\`\`mermaid\n${MERMAID}\n\`\`\`\n`;

interface Report {
	ok: boolean;
	exit: number;
	type?: string;
	mermaid?: string;
	partsFolder?: string;
	partsFolderSource?: string;
	installedVersion?: string | null;
	cloneVersion?: string;
	suggestedName?: string;
	problems: { kind: string; message: string; line?: number; field?: string }[];
}

function checkPart(args: string[], stdin?: string): { status: number | null; report: Report } {
	const run = spawnSync(process.execPath, [SCRIPT, ...args], { input: stdin ?? '', encoding: 'utf8' });
	const report = JSON.parse(run.stdout) as Report;
	expect(report.exit, 'the JSON gives the same exit code').toBe(run.status);
	return { status: run.status, report };
}

let vault = '';

/** Vault に置くファイル。中身が null ならフォルダ。 */
function put(path: string, body: string | null): string {
	const file = join(vault, path);
	if (body === null) {
		mkdirSync(file, { recursive: true });
		return file;
	}
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(file, body);
	return file;
}

function install(version = CLONE_VERSION, data?: unknown): void {
	put(`${CONFIG}/plugins/easy-mermaid/manifest.json`, JSON.stringify({ id: 'easy-mermaid', version }));
	if (data !== undefined) put(`${CONFIG}/plugins/easy-mermaid/data.json`, JSON.stringify(data));
}

beforeEach(() => {
	vault = mkdtempSync(join(tmpdir(), 'check-part-'));
	put(CONFIG, null);
});

afterEach(() => {
	rmSync(vault, { recursive: true, force: true });
});

describe('check-part on a part note', () => {
	it('exits 0 and gives the diagram type for a part that opens', () => {
		install();
		const note = put('Mermaid/Login.md', PART);
		expect(checkPart([note, '--vault', vault])).toEqual({
			status: 0,
			report: {
				ok: true,
				exit: 0,
				partsFolder: 'Mermaid',
				partsFolderSource: 'default',
				installedVersion: CLONE_VERSION,
				cloneVersion: CLONE_VERSION,
				type: 'flowchart',
				mermaid: MERMAID,
				problems: [],
			},
		});
	});

	it('exits 1 and names the note line for a part that does not open', () => {
		const note = put('Mermaid/Login.md', PART.replace('n2["Done"]', 'n2[Done]'));
		const { status, report } = checkPart([note]);
		expect(status).toBe(1);
		expect(report.problems).toEqual([expect.objectContaining({ kind: 'diagram', line: 4, message: 'Line 4 matches no flowchart node line or link line.' })]);
	});

	it('exits 2 when the file is not there', () => {
		const { status, report } = checkPart([join(vault, 'Mermaid/Nope.md')]);
		expect(status).toBe(2);
		expect(report.problems.map(({ kind }) => kind)).toEqual(['input']);
	});

	it('exits 2 on arguments it does not know', () => {
		expect(checkPart(['--wat']).status).toBe(2);
		expect(checkPart([]).status).toBe(2);
		expect(checkPart([join(vault, 'a.md'), '--stdin']).status).toBe(2);
	});

	it('does not wait for stdin when the arguments are wrong, even on a pipe that stays open', async () => {
		const child = spawn(process.execPath, [SCRIPT, join(vault, 'a.md'), '--stdin']);
		const status = await new Promise((resolve) => child.on('exit', resolve));
		child.stdin.destroy();
		expect(status).toBe(2);
	}, 20000);

	it('does not count the note itself as a note with the same name', () => {
		const note = put('Mermaid/Login.md', PART);
		expect(checkPart([note]).status).toBe(0);
	});

	it('exits 3 when another note in the folder has the same name in other case', () => {
		const note = put('Mermaid/login.md', PART);
		// 大文字と小文字を区別しないディスク（macOS の既定）には 2 つ置けない。CI の Linux で確かめる。
		if (existsSync(join(vault, 'Mermaid/LOGIN.md'))) return;
		put('Mermaid/Login.md', PART);
		expect(checkPart([note])).toMatchObject({ status: 3, report: { suggestedName: 'login 2', problems: [{ kind: 'note' }] } });
	});

	it('exits 3 when the note is outside the parts folder', () => {
		install();
		const note = put('Notes/Login.md', PART);
		const { status, report } = checkPart([note, '--vault', vault]);
		expect(status).toBe(3);
		expect(report.problems).toEqual([{ kind: 'note', message: 'The note is not in the parts folder "Mermaid" (spelled exactly so) or a folder under it.' }]);
	});

	it('exits 4 when the vault has another version of the plugin, before the diagram', () => {
		install('0.0.1');
		const note = put('Mermaid/Login.md', PART.replace('n1["Start"]', 'A["Start"]'));
		const { status, report } = checkPart([note, '--vault', vault]);
		expect(status).toBe(4);
		expect(report.problems.map(({ kind }) => kind)).toEqual(['version', 'diagram', 'diagram']);
	});

	it('exits 4 when the plugin\'s manifest in the vault cannot be read', () => {
		put(`${CONFIG}/plugins/easy-mermaid/manifest.json`, 'null');
		const note = put('Mermaid/Login.md', PART);
		expect(checkPart([note, '--vault', vault])).toMatchObject({ status: 4, report: { problems: [{ kind: 'version', message: expect.stringContaining('Ask the user to reinstall the plugin.') as string }] } });
	});

	it('reads the vault through a symbolic link as the same folder as the note', () => {
		install();
		const note = put('Mermaid/Login.md', PART);
		const link = `${vault}-link`;
		symlinkSync(vault, link);
		try {
			expect(checkPart([note, '--vault', link]).status).toBe(0);
		} finally {
			rmSync(link);
		}
	});

	it('reads a parts folder that is a link to a folder outside the vault as inside it', () => {
		install();
		const shared = mkdtempSync(join(tmpdir(), 'check-part-shared-'));
		try {
			writeFileSync(join(shared, 'Login.md'), PART);
			symlinkSync(shared, join(vault, 'Mermaid'));
			expect(checkPart([join(vault, 'Mermaid/Login.md'), '--vault', vault]).status).toBe(0);
		} finally {
			rmSync(shared, { recursive: true, force: true });
		}
	});

	it('takes the folder spelling on disk only when the disk treats the spellings as one folder', () => {
		install();
		put('Mermaid', null);
		const caseBlind = existsSync(join(vault, 'MERMAID'));
		const { status } = checkPart(['--target', join(vault, 'mermaid/Login.md'), '--vault', vault]);
		// macOS（既定）では同じフォルダ。Linux では別のフォルダができてしまうので、部品フォルダの外。
		expect(status).toBe(caseBlind ? 0 : 3);
	});

	it('still checks a note when the folder has a broken link', () => {
		const note = put('Mermaid/Login.md', PART);
		symlinkSync(join(vault, 'nowhere.md'), join(vault, 'Mermaid/Broken.md'));
		expect(checkPart([note]).status).toBe(0);
	});

	it('keeps checking after a problem, and returns every reason', () => {
		install('0.0.1');
		const missing = checkPart([join(vault, 'Mermaid/Nope.md'), '--vault', vault]);
		expect(missing.report.problems.map(({ kind }) => kind)).toEqual(['version', 'input']);
		put(`${CONFIG}/plugins/easy-mermaid/manifest.json`, 'not json');
		const broken = checkPart(['--stdin', '--target', join(vault, 'Mermaid/a#b.md'), '--vault', vault], 'graph TD; A-->B');
		expect(broken).toMatchObject({ status: 4, report: { partsFolder: 'Mermaid', suggestedName: 'a-b' } });
		expect(broken.report.problems.map(({ kind }) => kind)).toEqual(['version', 'diagram', 'note']);
	});

	it('exits 4 when the vault does not have the plugin', () => {
		const note = put('Mermaid/Login.md', PART);
		const { status, report } = checkPart([note, '--vault', vault]);
		expect(status).toBe(4);
		expect(report).toMatchObject({ installedVersion: null, problems: [{ kind: 'version', message: 'Easy Mermaid is not installed in this vault. Ask the user to install it.' }] });
	});
});

describe('check-part with --vault', () => {
	it('reads the parts folder the way the plugin does, in the spelling on disk', () => {
		install(CLONE_VERSION, { partsFolder: ' /diagrams//Parts/ ' });
		put('Diagrams/parts', null);
		expect(checkPart(['--vault', vault]).report).toMatchObject({ ok: true, partsFolder: 'Diagrams/parts', partsFolderSource: 'settings' });
	});

	it('does not guess the parts folder when the settings file cannot be read, and still reads the version', () => {
		install('0.0.1');
		put(`${CONFIG}/plugins/easy-mermaid/data.json`, '{ broken');
		const { status, report } = checkPart(['--vault', vault]);
		expect(status).toBe(4);
		expect(report).toMatchObject({ installedVersion: '0.0.1' });
		expect(report.partsFolder).toBeUndefined();
		expect(report.problems.map(({ kind }) => kind)).toEqual(['version', 'version']);
	});

	it('reads a settings file that is not an object as no setting, the way the plugin does', () => {
		install(CLONE_VERSION, null);
		expect(checkPart(['--vault', vault]).report).toMatchObject({ ok: true, partsFolder: 'Mermaid', partsFolderSource: 'default' });
	});

	it('finds the plugin by its manifest id when its folder has another name', () => {
		put(`${CONFIG}/plugins/easy-mermaid/data.json`, JSON.stringify({ partsFolder: 'Stale' }));
		put(`${CONFIG}/plugins/easy-mermaid-main/manifest.json`, JSON.stringify({ id: 'easy-mermaid', version: CLONE_VERSION }));
		put(`${CONFIG}/plugins/easy-mermaid-main/data.json`, JSON.stringify({ partsFolder: 'Parts' }));
		expect(checkPart(['--vault', vault]).report).toMatchObject({ ok: true, installedVersion: CLONE_VERSION, partsFolder: 'Parts' });
	});

	it('says it used the default folder when the setting is one the plugin does not use', () => {
		install(CLONE_VERSION, { partsFolder: '.hidden' });
		expect(checkPart(['--vault', vault]).report).toMatchObject({ partsFolder: 'Mermaid', partsFolderSource: 'default' });
	});

	it('uses another settings folder when it is given', () => {
		rmSync(join(vault, CONFIG), { recursive: true });
		put('.config/plugins/easy-mermaid/manifest.json', JSON.stringify({ id: 'easy-mermaid', version: CLONE_VERSION }));
		put('.config/plugins/easy-mermaid/data.json', JSON.stringify({ partsFolder: 'Parts' }));
		expect(checkPart(['--vault', vault]).status).toBe(2);
		expect(checkPart(['--vault', vault, '--config-dir', '.config']).report).toMatchObject({ ok: true, partsFolder: 'Parts' });
	});

	it('exits 2 when the vault is not a folder', () => {
		expect(checkPart(['--vault', join(vault, 'nope')]).status).toBe(2);
	});
});

describe('check-part with --stdin and --target', () => {
	it('checks a diagram from stdin with the planned path and the vault', () => {
		install();
		expect(checkPart(['--stdin', '--target', join(vault, 'Mermaid/Login.md'), '--vault', vault], MERMAID).report).toMatchObject({
			ok: true,
			type: 'flowchart',
			mermaid: MERMAID,
		});
	});

	it('exits 2 when nothing comes on stdin', () => {
		expect(checkPart(['--stdin'], '  \n')).toMatchObject({ status: 2, report: { problems: [{ kind: 'input', message: 'Nothing came on stdin. Pipe the Mermaid text or Diagram JSON in.' }] } });
	});

	it('turns Diagram JSON into the Mermaid to write', () => {
		const json = {
			type: 'flowchart',
			direction: 'LR',
			nodes: [{ id: 'n1', label: 'Start', shape: 'rectangle' }, { id: 'n2', label: 'Done', shape: 'rectangle' }],
			links: [{ from: 'n1', to: 'n2', style: 'arrow' }],
		};
		expect(checkPart(['--stdin'], JSON.stringify(json))).toMatchObject({ status: 0, report: { mermaid: MERMAID } });
	});

	it('exits 1 with the field for JSON the GUI does not open, and 2 for text that is not JSON', () => {
		const { status, report } = checkPart(['--stdin'], '{"type": "pie", "nodes": []}');
		expect(status).toBe(1);
		expect(report.problems).toEqual([{ kind: 'diagram', field: 'type', message: '"type" must be one of "flowchart", "sequence", "state", "mindmap".' }]);
		expect(checkPart(['--stdin'], '{"type": ').status).toBe(2);
	});

	it('exits 3 when the planned path already has a note, and suggests a free name', () => {
		install();
		put('Mermaid/Login.md', PART);
		expect(checkPart(['--target', join(vault, 'Mermaid/Login.md'), '--vault', vault])).toMatchObject({
			status: 3,
			report: { suggestedName: 'Login 2', problems: [{ kind: 'note' }] },
		});
	});

	it('exits 3 with the name to use when the planned name breaks the rule', () => {
		expect(checkPart(['--target', join(vault, 'Mermaid/a#b.md')])).toMatchObject({ status: 3, report: { suggestedName: 'a-b' } });
	});

	it('exits 3 when the planned path is outside the vault', () => {
		install();
		expect(checkPart(['--target', join(vault, '..', 'Login.md'), '--vault', vault]).report.problems).toEqual([
			{ kind: 'note', message: 'The note is outside the vault. Put it in the parts folder.' },
		]);
	});
});
