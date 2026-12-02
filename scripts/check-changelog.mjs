#!/usr/bin/env node
// CHANGELOG.md がリリースできる形かを確かめる。release.yml がタグの中身で回し、手元でもタグの前に回せる。
//   node scripts/check-changelog.mjs <version> [path]   （path の既定は CHANGELOG.md）
// 確かめる物：
//   - `## [<version>] - YYYY-MM-DD` の見出しが 1 つ（`未リリース` のままや、ありえない日付なら落ちる）。今日の日付かまでは見ない。
//   - 末尾のリンク `[<version>]: https://github.com/<owner>/<repo>/compare/<前の版>...<version>` が 1 つ
//     （Markdown は同じ名前のリンクの最初の 1 つを使い、3 字までの字下げも定義と読むので、古い `...HEAD` の行が上に残っていても落とす）。
//     前の版は、その見出しの 1 つ下にある版の見出し。下に版が無い最初の版は `.../releases/tag/<version>`。
// 落ちたら GitHub Actions の `::error::` で理由を出し、exit 1。
import fs from 'node:fs';

// Actions はメッセージの % と改行を符号として読むので、そのまま出すと表示が変わる。
const annotate = (message) => console.error(`::error::${message.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A')}`);
const fail = (errors) => {
	errors.forEach(annotate);
	process.exit(1);
};

const [version, file = 'CHANGELOG.md'] = process.argv.slice(2);
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
	fail([`version must be X.Y.Z without "v", got "${version ?? ''}" (usage: node scripts/check-changelog.mjs <version> [path])`]);
}
let text = '';
try {
	text = fs.readFileSync(file, 'utf8');
} catch (error) {
	fail([`cannot read ${file}: ${error.message}`]);
}

const lines = text.split(/\r?\n/);
const sections = lines.flatMap((line) => {
	const found = line.match(/^## \[(\d+\.\d+\.\d+)\]/);
	return found ? [{ version: found[1], line }] : [];
});
const mine = sections.filter((section) => section.version === version);
if (mine.length === 0) fail([`${file}: no "## [${version}] - YYYY-MM-DD" heading`]);
if (mine.length > 1) fail([`${file}: ${mine.length} headings for ${version}: ${mine.map((section) => `"${section.line}"`).join(', ')}`]);

const errors = [];

const heading = mine[0].line;
const date = heading.match(/^## \[[\d.]+\] - (\d{4}-\d{2}-\d{2})\s*$/)?.[1];
const time = Date.parse(`${date}T00:00:00Z`);
if (!date || Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) {
	errors.push(`${file}: heading must be "## [${version}] - YYYY-MM-DD", found "${heading}"`);
}

const previous = sections[sections.indexOf(mine[0]) + 1]?.version;
const target = previous ? `compare/${previous}...${version}` : `releases/tag/${version}`;
const expected = `[${version}]: https://github.com/<owner>/<repo>/${target}`;
const links = lines.filter((line) => line.replace(/^ {0,3}/, '').startsWith(`[${version}]:`)).map((line) => line.trim());
if (links.length === 0) {
	errors.push(`${file}: no "${expected}" link`);
} else if (links.length > 1) {
	errors.push(`${file}: ${links.length} links for ${version}, keep only "${expected}": ${links.map((line) => `"${line}"`).join(', ')}`);
} else if (links[0].match(/^\[[\d.]+\]: https:\/\/github\.com\/[^/\s]+\/[^/\s]+\/(\S+)\s*$/)?.[1] !== target) {
	errors.push(`${file}: link must be "${expected}", found "${links[0]}"`);
}

if (errors.length > 0) fail(errors);
console.log(`${file}: ${version} is dated and linked`);
