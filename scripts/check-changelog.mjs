#!/usr/bin/env node
// CHANGELOG.md がリリースできる形かを確かめる。release.yml がタグの中身で回し、手元でもタグの前に回せる。
//   node scripts/check-changelog.mjs <version> [path]   （path の既定は CHANGELOG.md）
// 確かめる物：
//   - `## [<version>] - YYYY-MM-DD` の見出し（`未リリース` のままや、ありえない日付なら落ちる）。今日の日付かまでは見ない。
//   - 末尾のリンク `[<version>]: https://github.com/<owner>/<repo>/compare/<前の版>...<version>`。
//     前の版は、その見出しの 1 つ下にある版の見出し。下に版が無い最初の版は `.../releases/tag/<version>`。
// 落ちたら GitHub Actions の `::error::` で理由を出し、exit 1。
import fs from 'node:fs';

const [version, file = 'CHANGELOG.md'] = process.argv.slice(2);

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
	console.error('usage: node scripts/check-changelog.mjs <version> [path]   (version is X.Y.Z, no "v")');
	process.exit(2);
}

const fail = (errors) => {
	// Actions はメッセージの % と改行を符号として読むので、そのまま出すと表示が変わる。
	for (const error of errors) console.error(`::error::${error.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
	process.exit(1);
};

if (!fs.existsSync(file)) fail([`${file} not found`]);

const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
const versions = lines.map((line) => line.match(/^## \[(\d+\.\d+\.\d+)\]/)?.[1]).filter(Boolean);
const at = versions.indexOf(version);
if (at < 0) fail([`${file}: no "## [${version}] - YYYY-MM-DD" heading`]);

const errors = [];

const heading = lines.find((line) => line.startsWith(`## [${version}]`));
const date = heading.match(/^## \[[\d.]+\] - (\d{4}-\d{2}-\d{2})\s*$/)?.[1];
const time = Date.parse(`${date}T00:00:00Z`);
if (!date || Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) {
	errors.push(`${file}: heading must be "## [${version}] - YYYY-MM-DD", found "${heading}"`);
}

const previous = versions[at + 1];
const target = previous ? `compare/${previous}...${version}` : `releases/tag/${version}`;
const expected = `[${version}]: https://github.com/<owner>/<repo>/${target}`;
const links = lines.filter((line) => line.startsWith(`[${version}]:`));
const linked = links.some((line) => line.match(/^\[[\d.]+\]: https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/(\S+)\s*$/)?.[1] === target);
if (!linked) {
	errors.push(links.length > 0 ? `${file}: link must be "${expected}", found "${links[0]}"` : `${file}: no "${expected}" link`);
}

if (errors.length > 0) fail(errors);
console.log(`${file}: ${version} is dated and linked`);
