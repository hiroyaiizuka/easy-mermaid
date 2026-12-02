import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// release.yml がタグの中の CHANGELOG.md を確かめる scripts/check-changelog.mjs。
// 0.2.0 は日付を直す PR をタグの後に入れ、タグの中の CHANGELOG が「未リリース」と「...HEAD」のまま残った（2026-12-02）。

const REPO = 'https://github.com/hiroyaiizuka/easy-mermaid';

const changelog = (heading: string, link: string): string => [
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

const run = (version: string, text: string) => {
	const file = join(mkdtempSync(join(tmpdir(), 'changelog-')), 'CHANGELOG.md');
	writeFileSync(file, text);
	const result = spawnSync(process.execPath, ['scripts/check-changelog.mjs', version, file], { encoding: 'utf8' });
	return { status: result.status, stderr: result.stderr };
};

describe('check-changelog', () => {
	it('passes a dated heading with a compare link to the tag', () => {
		const result = run('0.2.0', changelog('## [0.2.0] - 2026-12-02', `[0.2.0]: ${REPO}/compare/0.1.0...0.2.0`));
		expect(result).toEqual({ status: 0, stderr: '' });
	});

	it('passes the first release, which links to its tag page', () => {
		expect(run('0.1.0', changelog('## [0.2.0] - 2026-12-02', `[0.2.0]: ${REPO}/compare/0.1.0...0.2.0`)).status).toBe(0);
	});

	it('fails the 0.2.0 tag as it was released: undated and compared to HEAD', () => {
		const result = run('0.2.0', changelog('## [0.2.0] - 未リリース', `[0.2.0]: ${REPO}/compare/0.1.0...HEAD`));
		expect(result.status).toBe(1);
		expect(result.stderr).toContain('::error::');
		expect(result.stderr).toContain('found "## [0.2.0] - 未リリース"');
		expect(result.stderr).toContain(`found "[0.2.0]: ${REPO}/compare/0.1.0...HEAD"`);
	});

	it('fails a version that has no section', () => {
		const result = run('0.3.0', changelog('## [0.2.0] - 2026-12-02', `[0.2.0]: ${REPO}/compare/0.1.0...0.2.0`));
		expect(result.status).toBe(1);
		expect(result.stderr).toContain('no "## [0.3.0] - YYYY-MM-DD" heading');
	});

	it('reads the dots in the version literally', () => {
		const result = run('0.2.0', changelog('## [0.2.0] - 2026-12-02', `[0.2.0]: ${REPO}/compare/0.1.0...0x2x0`));
		expect(result.status).toBe(1);
	});
});
