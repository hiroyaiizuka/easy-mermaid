import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// release.yml がタグの中の CHANGELOG.md を確かめる scripts/check-changelog.mjs。
// 0.2.0 は日付を直す PR をタグの後に入れ、タグの中の CHANGELOG が「未リリース」と「...HEAD」のまま残った（2026-12-02）。

const SCRIPT = fileURLToPath(new URL('../scripts/check-changelog.mjs', import.meta.url));
const REPO = 'https://github.com/hiroyaiizuka/easy-mermaid';
const RELEASED = { heading: '## [0.2.0] - 2026-12-02', link: `[0.2.0]: ${REPO}/compare/0.1.0...0.2.0` };

const changelog = ({ heading, link }: { heading: string; link: string }): string => [
	'# Changelog',
	'',
	heading,
	'',
	'- 変更',
	'',
	'## [0.1.0] - 2026-11-29',
	'',
	'- 最初の版',
	'',
	link,
	`[0.1.0]: ${REPO}/releases/tag/0.1.0`,
	'',
].join('\n');

let dir = '';
beforeAll(() => {
	dir = mkdtempSync(join(tmpdir(), 'changelog-'));
});
afterAll(() => {
	rmSync(dir, { recursive: true, force: true });
});

const run = (version: string, entry: { heading: string; link: string }) => {
	const file = join(dir, 'CHANGELOG.md');
	writeFileSync(file, changelog(entry));
	const result = spawnSync(process.execPath, [SCRIPT, version, file], { encoding: 'utf8' });
	return { status: result.status, stderr: result.stderr };
};

describe('check-changelog', () => {
	it('passes a dated heading with a compare link from the previous version', () => {
		expect(run('0.2.0', RELEASED)).toEqual({ status: 0, stderr: '' });
	});

	it('passes the first release, which links to its tag page', () => {
		expect(run('0.1.0', RELEASED)).toEqual({ status: 0, stderr: '' });
	});

	it('fails the 0.2.0 tag as it was released: undated and compared to HEAD', () => {
		const result = run('0.2.0', { heading: '## [0.2.0] - 未リリース', link: `[0.2.0]: ${REPO}/compare/0.1.0...HEAD` });
		expect(result.status).toBe(1);
		expect(result.stderr).toContain('::error::');
		expect(result.stderr).toContain('found "## [0.2.0] - 未リリース"');
		expect(result.stderr).toContain(`found "[0.2.0]: ${REPO}/compare/0.1.0...HEAD"`);
	});

	it.each(['2026-13-45', '2026-02-30'])('fails a date that does not exist: %s', (date) => {
		const result = run('0.2.0', { ...RELEASED, heading: `## [0.2.0] - ${date}` });
		expect(result.status).toBe(1);
		expect(result.stderr).toContain(`found "## [0.2.0] - ${date}"`);
	});

	it('fails a compare link from a version other than the one below it', () => {
		const result = run('0.2.0', { ...RELEASED, link: `[0.2.0]: ${REPO}/compare/0.0.9...0.2.0` });
		expect(result.status).toBe(1);
		expect(result.stderr).toContain('compare/0.1.0...0.2.0');
	});

	it('fails a tag-page link on a release that has a previous version', () => {
		expect(run('0.2.0', { ...RELEASED, link: `[0.2.0]: ${REPO}/releases/tag/0.2.0` }).status).toBe(1);
	});

	it('fails a stale HEAD link left above the right one, because Markdown uses the first', () => {
		const result = run('0.2.0', { ...RELEASED, link: `  [0.2.0]: ${REPO}/compare/0.1.0...HEAD\n${RELEASED.link}` });
		expect(result.status).toBe(1);
		expect(result.stderr).toContain('2 links for 0.2.0');
	});

	it('fails a section without its link', () => {
		const result = run('0.2.0', { ...RELEASED, link: '' });
		expect(result.status).toBe(1);
		expect(result.stderr).toContain(`no "[0.2.0]: https://github.com/<owner>/<repo>/compare/0.1.0...0.2.0" link`);
	});

	it('fails a version with two sections', () => {
		const result = run('0.2.0', { ...RELEASED, heading: `${RELEASED.heading}\n\n## [0.2.0] - 未リリース` });
		expect(result.status).toBe(1);
		expect(result.stderr).toContain('2 headings for 0.2.0');
	});

	it('fails a version that has no section', () => {
		const result = run('0.3.0', RELEASED);
		expect(result.status).toBe(1);
		expect(result.stderr).toContain('no "## [0.3.0] - YYYY-MM-DD" heading');
	});
});
