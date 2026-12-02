import { describe, expect, it } from 'vitest';
import { checkPartLocation, checkPartName, checkPartNote, checkVersion, exitCodeOf, type Finding } from '../src/core/part-check';

const BLOCK = '```mermaid\nflowchart LR\n    n1["Start"]\n    n2["Done"]\n    n1 --> n2\n```';
const MERMAID = 'flowchart LR\n    n1["Start"]\n    n2["Done"]\n    n1 --> n2';

const messages = (findings: readonly Finding[]) => findings.map(({ kind, message, line }) => ({ kind, message, ...(line === undefined ? {} : { line }) }));

describe('checkPartNote', () => {
	it('opens a note that is only the block, with or without frontmatter', () => {
		expect(checkPartNote(`${BLOCK}\n`)).toEqual({ findings: [], diagram: { type: 'flowchart', mermaid: MERMAID } });
		expect(checkPartNote(`---\ntags: [diagram]\n---\n\n${BLOCK}\n\n`)).toEqual({ findings: [], diagram: { type: 'flowchart', mermaid: MERMAID } });
		expect(checkPartNote(`${BLOCK}\n`.replace(/\n/g, '\r\n')).findings).toEqual([]);
	});

	it.each([
		['text before the block', `Intro\n\n${BLOCK}\n`],
		['text after the block', `${BLOCK}\nOutro\n`],
		['a second block', `${BLOCK}\n\n${BLOCK}\n`],
		['%% around the block', `%%\n${BLOCK}\n%%\n`],
	])('flags %s, and still checks the diagram', (_, text) => {
		const checked = checkPartNote(text);
		expect(messages(checked.findings)).toEqual([{ kind: 'note', message: 'The note must hold only one ```mermaid block after any frontmatter. Remove the other text, the second block, or the %% around the block.' }]);
		expect(checked.diagram?.type).toBe('flowchart');
	});

	it.each([
		['excalidraw-plugin: parsed'],
		['"excalidraw-plugin": parsed'],
		['\'excalidraw-plugin\' : raw'],
	])('flags a note the parts list takes for an Excalidraw drawing (%s)', (line) => {
		expect(messages(checkPartNote(`---\n${line}\n---\n${BLOCK}\n`).findings)).toEqual([
			{ kind: 'note', message: 'The frontmatter has "excalidraw-plugin", so the parts list skips this note as an Excalidraw drawing. Remove it.' },
		]);
	});

	it('reads a note that starts with a byte order mark', () => {
		expect(checkPartNote(`\uFEFF---\ntitle: x\n---\n${BLOCK}\n`).findings).toEqual([]);
		expect(checkPartNote(`\uFEFF${BLOCK}\n`)).toEqual({ findings: [], diagram: { type: 'flowchart', mermaid: MERMAID } });
	});

	it('names a frontmatter with no closing line, rather than asking to remove text', () => {
		expect(messages(checkPartNote(`---\ntitle: x\n${BLOCK}\n`).findings)).toEqual([
			{ kind: 'note', message: 'The frontmatter on line 1 has no closing --- line. Add one after the frontmatter.' },
		]);
	});

	it('flags a note with no closed block', () => {
		expect(checkPartNote('Just text\n')).toEqual({
			findings: [{ kind: 'note', message: 'The note has no closed ```mermaid block. A part note holds one ```mermaid block.' }],
			diagram: null,
		});
	});

	it('names the line of the note, not of the block, when the diagram does not open', () => {
		const text = `---\ntitle: x\n---\n${BLOCK.replace('n2["Done"]', 'B["Done"]')}\n`;
		expect(messages(checkPartNote(text).findings)).toEqual([
			{ kind: 'diagram', line: 7, message: 'Line 7 uses the id "B". The GUI opens only ids n1, n2, n3, … (n and a number from 1 that does not start with 0, up to 9 digits).' },
			{ kind: 'diagram', line: 8, message: 'Line 8 links to "n2", which is not the id of a node line.' },
		]);
		expect(text.split('\n')[6]).toBe('    B["Done"]');
	});
});

describe('checkPartName', () => {
	it('accepts a name the extract command would write, when no other note has it', () => {
		expect(checkPartName('Login flow.md', ['Other.md'])).toEqual({ findings: [] });
	});

	it('suggests the name toPartName makes when the name breaks the rule', () => {
		expect(checkPartName('a/b: c?.md', [])).toMatchObject({ suggestedName: 'a-b- c-' });
		expect(checkPartName('Draft. .md', [])).toMatchObject({ suggestedName: 'Draft' });
	});

	it('compares a decomposed (NFD) name as NFC, so the disk spelling alone is not an error', () => {
		expect(checkPartName('Café.md', [])).toEqual({ findings: [] });
	});

	it('drops .excalidraw, which toPartName keeps', () => {
		expect(checkPartName('Board.excalidraw.md', [])).toEqual({
			findings: [{ kind: 'note', message: '"Board.excalidraw.md" ends in .excalidraw.md, so the parts list skips it as an Excalidraw drawing.' }],
			suggestedName: 'Board',
		});
	});

	it('numbers a name with nothing usable left, the way the extract command does', () => {
		expect(checkPartName('....md', ['Mermaid part 1.md'])).toEqual({
			findings: [{ kind: 'note', message: '"..." has no characters a part name can use.' }],
			suggestedName: 'Mermaid part 2',
		});
	});

	it('refuses a name another note in the folder has, without regard to case', () => {
		expect(checkPartName('login.md', ['Login.md'])).toEqual({
			findings: [{ kind: 'note', message: '"Login.md" is already in this folder (names are compared without case). Do not overwrite it. Pick another name.' }],
			suggestedName: 'login 2',
		});
	});

	it('refuses a file that is not a Markdown note', () => {
		expect(messages(checkPartName('Login.txt', []).findings)).toEqual([{ kind: 'note', message: '"Login.txt" does not end in .md. A part note is a Markdown note.' }]);
	});
});

describe('checkPartLocation', () => {
	it('accepts the parts folder and the folders under it', () => {
		expect(checkPartLocation('Mermaid/Login.md', 'Mermaid')).toEqual([]);
		expect(checkPartLocation('Mermaid/Auth/Login.md', 'Mermaid')).toEqual([]);
		expect(checkPartLocation('Café/Login.md', 'Café')).toEqual([]);
	});

	it('refuses a folder whose name starts with ".", which Obsidian does not list', () => {
		expect(messages(checkPartLocation('Mermaid/.drafts/Login.md', 'Mermaid'))).toEqual([
			{ kind: 'note', message: 'The note is in a folder whose name starts with ".". Obsidian does not list such folders, so the part would not show. Use a folder without a leading ".".' },
		]);
	});

	it('refuses another folder, a folder spelled with other case, and a path outside the vault', () => {
		expect(checkPartLocation('Notes/Login.md', 'Mermaid')).toHaveLength(1);
		expect(checkPartLocation('MermaidOld/Login.md', 'Mermaid')).toHaveLength(1);
		expect(checkPartLocation('mermaid/Login.md', 'Mermaid')).toHaveLength(1);
		expect(checkPartLocation('Login.md', 'Mermaid')).toHaveLength(1);
		expect(messages(checkPartLocation('../Mermaid/Login.md', 'Mermaid'))).toEqual([{ kind: 'note', message: 'The note is outside the vault. Put it in the parts folder.' }]);
		expect(messages(checkPartLocation('D:/Notes/Login.md', 'Mermaid'))).toEqual([{ kind: 'note', message: 'The note is outside the vault. Put it in the parts folder.' }]);
	});
});

describe('checkVersion', () => {
	it('passes when the vault has the same version as the clone', () => {
		expect(checkVersion('0.3.0', '0.3.0')).toEqual([]);
	});

	it('flags another version, and a vault without the plugin', () => {
		expect(messages(checkVersion('0.2.0', '0.3.0'))).toEqual([{
			kind: 'version',
			message: 'The vault has Easy Mermaid 0.2.0, but this clone is 0.3.0. Ask the user to update the plugin, or check out the tag 0.2.0 in the clone (check-part comes with 0.3.0 and later).',
		}]);
		expect(messages(checkVersion(null, '0.3.0'))).toEqual([{ kind: 'version', message: 'Easy Mermaid is not installed in this vault. Ask the user to install it.' }]);
	});
});

describe('exitCodeOf', () => {
	const of = (...kinds: Finding['kind'][]) => exitCodeOf(kinds.map((kind) => ({ kind, message: kind })));

	it('is 0 with nothing to fix, and the code of a single kind otherwise', () => {
		expect([of(), of('diagram'), of('input'), of('note'), of('version'), of('internal')]).toEqual([0, 1, 2, 3, 4, 70]);
	});

	it('takes input, then version, then diagram, then note when they overlap', () => {
		expect(of('note', 'diagram', 'version', 'input')).toBe(2);
		expect(of('note', 'diagram', 'version')).toBe(4);
		expect(of('note', 'diagram')).toBe(1);
		expect(of('note', 'internal', 'input')).toBe(70);
	});
});
