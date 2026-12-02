#!/usr/bin/env node
// 部品ノートが Easy Mermaid の GUI で開けるかを確かめる。使い方は、引数なしで動かすと出る。
// 判定はプラグインと同じ TypeScript（src/core）なので、動かすたびに cli/check-part.ts を esbuild で束ね、
// git 管理外の node_modules/.cache に置いて読む。先に clone で `npm ci` を済ませておく。
// JSON を 1 つ出し、0（開ける）・1（図）・2（入力）・3（ノート）・4（版）・70（check-part の故障）で終わる。
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const INTERNAL = 70;
const root = fileURLToPath(new URL('..', import.meta.url));

/** @type {{ ok: boolean; exit: number; problems: { kind: string; message: string }[] }} */
let report;
try {
	const { build } = await import('esbuild');
	const result = await build({
		entryPoints: [path.join(root, 'cli', 'check-part.ts')],
		bundle: true,
		platform: 'node',
		format: 'cjs',
		target: 'node22',
		write: false,
		logLevel: 'silent',
	});
	const code = result.outputFiles[0]?.text;
	if (code === undefined) throw new Error('esbuild produced no output');
	// 中身のハッシュの名前にし、一時ファイルから rename する（同時に動いた別の実行が、書きかけを読まない）。
	const cache = path.join(root, 'node_modules', '.cache', 'easy-mermaid');
	const bundle = path.join(cache, `check-part-${createHash('sha256').update(code).digest('hex').slice(0, 16)}.cjs`);
	if (!fs.existsSync(bundle)) {
		fs.mkdirSync(cache, { recursive: true });
		const partial = `${bundle}.${process.pid}.tmp`;
		fs.writeFileSync(partial, code);
		try {
			fs.renameSync(partial, bundle);
		} catch (error) {
			// Windows では、同時に動いた別の実行が先に置いた物の上には rename できない。中身は同じなので、それを使う。
			fs.rmSync(partial, { force: true });
			if (!fs.existsSync(bundle)) throw error;
		}
		// 前のコードの束は、1 日たってから消す（その版の実行が、まだ読もうとしているかもしれない）。
		const stale = Date.now() - 24 * 60 * 60 * 1000;
		for (const name of fs.readdirSync(cache)) {
			const file = path.join(cache, name);
			// 別の実行が、同じ物を同時に rename か消すことがある。
			const modified = fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? Infinity;
			if (/^check-part-/.test(name) && file !== bundle && modified < stale) fs.rmSync(file, { force: true });
		}
	}
	const { checkPart, wantsStdin } = createRequire(import.meta.url)(bundle);
	const args = process.argv.slice(2);
	// 標準入力は流れとして読む（ノンブロッキングのパイプでは同期の読み取りが失敗する）。端末からは読まない（待ち続けるため）。
	let stdin = '';
	if (wantsStdin(args) && !process.stdin.isTTY) {
		process.stdin.setEncoding('utf8');
		for await (const chunk of process.stdin) stdin += chunk;
	}
	report = checkPart(args, root, () => stdin);
} catch (error) {
	const message = error instanceof Error ? error.message : String(error);
	report = {
		ok: false,
		exit: INTERNAL,
		problems: [{ kind: 'internal', message: `check-part could not start. Run npm ci in the clone, then try again. Do not change the diagram. ${message}` }],
	};
}
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exitCode = report.exit;
