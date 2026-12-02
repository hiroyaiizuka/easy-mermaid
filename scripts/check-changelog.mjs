#!/usr/bin/env node
// CHANGELOG.md がリリースできる形かを確かめる。release.yml がタグの中身で回し、手元でもタグの前に回せる。
//   node scripts/check-changelog.mjs <version> [path]   （path の既定は CHANGELOG.md）
// 確かめる物：
//   - `## [<version>] - YYYY-MM-DD` の見出し（`未リリース` のままなら落ちる）。今日の日付かまでは見ない。
//   - 末尾のリンク `[<version>]: https://github.com/<owner>/<repo>/compare/<前の版>...<version>`。
//     最初の版は比べる相手が無いので `.../releases/tag/<version>` も通す。`...HEAD` のままなら落ちる。
// 落ちたら GitHub Actions の `::error::` で理由を出し、exit 1。
import fs from 'node:fs';

const [version, file = 'CHANGELOG.md'] = process.argv.slice(2);

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
	console.error('usage: node scripts/check-changelog.mjs <version> [path]   (version is X.Y.Z, no "v")');
	process.exit(2);
}

if (!fs.existsSync(file)) {
	console.error(`::error::${file} not found`);
	process.exit(1);
}

const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
const v = version.replaceAll('.', '\\.');
const errors = [];

const headings = lines.filter((line) => line.startsWith(`## [${version}]`));
if (!headings.some((line) => new RegExp(`^## \\[${v}\\] - \\d{4}-\\d{2}-\\d{2}\\s*$`).test(line))) {
	errors.push(headings.length > 0
		? `${file}: heading must be "## [${version}] - YYYY-MM-DD", found "${headings[0]}"`
		: `${file}: no "## [${version}] - YYYY-MM-DD" heading`);
}

const links = lines.filter((line) => line.startsWith(`[${version}]:`));
const repo = 'https://github\\.com/[^/\\s]+/[^/\\s]+';
const linkPattern = new RegExp(`^\\[${v}\\]: ${repo}/(compare/\\S+\\.\\.\\.${v}|releases/tag/${v})\\s*$`);
if (!links.some((line) => linkPattern.test(line))) {
	errors.push(links.length > 0
		? `${file}: link must be "[${version}]: https://github.com/<owner>/<repo>/compare/<previous>...${version}", found "${links[0]}"`
		: `${file}: no "[${version}]: https://github.com/<owner>/<repo>/compare/<previous>...${version}" link`);
}

for (const error of errors) console.error(`::error::${error}`);
if (errors.length > 0) process.exit(1);
console.log(`${file}: ${version} is dated and linked`);
