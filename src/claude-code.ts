import { Platform } from 'obsidian';
import {
	ASK_TIMEOUT_MS, childEnv, childPath, type ChildLike, type ChildOutcome, CLAUDE_CODE_ARGS, claudeCandidates, folderOf, KILL_GRACE_MS, readClaudeOutput, readShellLookup,
	readWhere, SHELL_LOOKUP_SCRIPT, SHELL_LOOKUP_TIMEOUT_MS, type ShellLookup, supervise, type Supervised, type Timers,
} from './core/claude-code';
import { CLAUDE_DESKTOP_ONLY, CLAUDE_NOT_FOUND, claudePathUnusable, claudeTimedOut } from './core/notices';

/**
 * 手元の Claude Code（`claude -p`）を子プロセスで呼ぶ。プラグインの中で Node（child_process・fs・os・path・process）を触るのは、このモジュールだけ。
 * Node のモジュールは、デスクトップアプリの時だけ、使う直前に読み込む（モバイルでは読み込まない。`isDesktopOnly` は false のまま）。
 * 引数・PATH・環境変数・答えの読み方・止め方は src/core/claude-code.ts（Node に依存しない）。
 */

/** Ask の終わり方。 */
export type AskOutcome
	= | { kind: 'answer'; answer: string; durationMs: number | null; costUsd: number | null }
		| { kind: 'failed'; reason: string }
		| { kind: 'notFound'; reason: string }
		| { kind: 'cancelled' };

/** 走っている Ask。`stop` は何度呼んでもよい。 */
export interface AskRun {
	readonly done: Promise<AskOutcome>;
	stop(): void;
}

/** 見つけた claude と、子プロセスに渡す PATH。 */
interface Located {
	claude: string;
	path: string;
}

/**
 * テストだけが答えを待つ長さを縮めるための環境変数（ミリ秒）。正の整数でなければ無視し、既定の 120 秒のまま。
 * 実機 E2E は Obsidian の中の `process.env` に書く（利用者の設定にはしない）。
 */
const TIMEOUT_OVERRIDE_ENV = 'EASY_MERMAID_ASK_TIMEOUT_MS';

const windowTimers: Timers = {
	setTimeout: (callback, ms) => window.setTimeout(callback, ms),
	clearTimeout: (id) => window.clearTimeout(id),
};

type NodeApis = Awaited<ReturnType<typeof loadNode>>;

/** Node のモジュールを読む。デスクトップアプリでなければ読まずに断る。 */
async function loadNode() {
	if (!Platform.isDesktop) throw new Error(CLAUDE_DESKTOP_ONLY);
	if (!Platform.isDesktopApp) throw new Error(CLAUDE_DESKTOP_ONLY);
	const [childProcess, fs, os, path, processModule] = await Promise.all([import('child_process'), import('fs'), import('os'), import('path'), import('process')]);
	return { childProcess, fs, os, path, process: processModule.default };
}

export class ClaudeCode {
	/** 自動で見つけた claude と PATH。設定を変えたら捨てる（`forget`）。 */
	private found: Located | null = null;
	private running: AskRun | null = null;

	/** `claudeCodePath` は今の設定「Claude Code path」を返す（空なら自動で探す）。 */
	constructor(private readonly claudeCodePath: () => string) {}

	/** 設定が変わったら、覚えた場所を捨てる。 */
	forget(): void {
		this.found = null;
	}

	/** 走っている Ask を止める（プラグインの unload）。 */
	stop(): void {
		this.running?.stop();
	}

	/**
	 * 依頼文を claude の標準入力に書き、答えを待つ。同時に 1 件だけ（走っている間に呼ぶと、すぐに失敗を返す）。
	 * `onAsking` は claude を見つけて起動した時に呼ぶ（表示を「探している」から「待っている」に替える）。
	 */
	ask(prompt: string, onAsking: () => void): AskRun {
		if (this.running) return { done: Promise.resolve({ kind: 'failed', reason: 'Claude Code is already working on a diagram.' }), stop: () => undefined };
		let stopped = false;
		let current: Supervised | null = null;
		const watch = (supervised: Supervised) => {
			current = supervised;
			if (stopped) supervised.stop();
		};
		const done = this.run(prompt, onAsking, () => stopped, watch)
			.catch((error: unknown): AskOutcome => ({ kind: 'failed', reason: error instanceof Error ? error.message : String(error) }))
			.finally(() => {
				if (this.running === run) this.running = null;
			});
		const run: AskRun = {
			done,
			stop: () => {
				stopped = true;
				current?.stop();
			},
		};
		this.running = run;
		return run;
	}

	private async run(prompt: string, onAsking: () => void, stopped: () => boolean, watch: (supervised: Supervised) => void): Promise<AskOutcome> {
		const node = await loadNode();
		const located = await this.locate(node, watch, stopped);
		if (stopped()) return { kind: 'cancelled' };
		if ('reason' in located) return located;
		const dir = node.fs.mkdtempSync(node.path.join(node.os.tmpdir(), 'easy-mermaid-'));
		// 時間切れ・キャンセルでは、子プロセスが終わるのを待たずに答え、一時フォルダは終わってから消す。
		let removeLater = false;
		try {
			const child = node.childProcess.spawn(located.claude, [...CLAUDE_CODE_ARGS], {
				cwd: dir,
				env: childEnv(node.process.env, located.path),
				stdio: ['pipe', 'pipe', 'pipe'],
				// 自分の組（プロセスグループ）で起こし、止めるときは組ごと止める（claude が起こした子も残さない）。
				detached: node.process.platform !== 'win32',
				windowsHide: true,
			});
			const timeoutMs = askTimeoutMs(node);
			const supervised = supervise(groupKill(node, child), windowTimers, timeoutMs);
			watch(supervised);
			// claude が標準入力を読まずに終わっても、書き込みの失敗で落ちないようにする（答えは終わりの番号と出力で見る）。
			child.stdin.on('error', () => undefined);
			child.stdin.end(prompt);
			onAsking();
			const outcome = await supervised.done;
			if (outcome.kind === 'cancelled' || outcome.kind === 'timedOut') {
				// 一時フォルダは、子プロセスが本当に終わってから消す（SIGKILL の後でも終わらなければ、待つのをやめて消す）。
				removeLater = true;
				void Promise.race([supervised.exit, sleep(KILL_GRACE_MS + 1_000)]).then(() => removeFolder(node, dir));
			}
			// 見つけた後に claude が動いた・消えた（入れ直しなど）かもしれないので、起こせなければ次は探し直す。
			if (outcome.kind === 'failed') this.forget();
			return askOutcome(outcome, timeoutMs);
		} finally {
			if (!removeLater) removeFolder(node, dir);
		}
	}

	/**
	 * claude の場所と PATH。設定「Claude Code path」が空でなければ、それ（実行できなければ理由）。
	 * 空なら (1) ログインシェルに聞く (2) よくある場所（Windows は `where claude`）(3) 見つからない。見つけた物は `forget` まで覚えておく
	 * （探している途中で止めたときは、ログインシェルの答えを待たずに決めた場所かもしれないので、覚えない）。
	 */
	private async locate(node: NodeApis, watch: (supervised: Supervised) => void, stopped: () => boolean): Promise<Located | { kind: 'notFound'; reason: string }> {
		const { delimiter } = node.path;
		const { env, platform } = node.process;
		const obsidianPath = env.PATH ?? '';
		const home = env.HOME || node.os.homedir();
		const candidates = claudeCandidates(home);
		const candidateFolders = candidates.map(folderOf);
		const setting = this.claudeCodePath().trim();
		if (setting !== '') {
			if (!runnable(node, setting)) return { kind: 'notFound', reason: claudePathUnusable(setting) };
			return { claude: setting, path: childPath(null, [folderOf(setting), ...candidateFolders], obsidianPath, delimiter) };
		}
		if (this.found) return this.found;

		let claude: string | null = null;
		let shell: ShellLookup = { claude: null, path: null };
		if (platform === 'win32') {
			const where = await this.capture(node, 'where', ['claude'], watch);
			claude = where === null ? null : readWhere(where);
		} else {
			const output = await this.capture(node, env.SHELL || '/bin/zsh', ['-lic', SHELL_LOOKUP_SCRIPT], watch);
			shell = output === null ? shell : readShellLookup(output);
			claude = [shell.claude, ...(shell.path ?? '').split(delimiter).filter((folder) => folder !== '').map((folder) => node.path.join(folder, 'claude'))]
				.find((file): file is string => file !== null && runnable(node, file)) ?? null;
		}
		claude ??= candidates.find((file) => runnable(node, file)) ?? null;
		if (claude === null || !runnable(node, claude)) return { kind: 'notFound', reason: CLAUDE_NOT_FOUND };
		const found = { claude, path: childPath(shell.path, [folderOf(claude), ...candidateFolders], obsidianPath, delimiter) };
		if (!stopped()) this.found = found;
		return found;
	}

	/** 短いコマンドを走らせ、標準出力を返す（3 秒で諦めて null）。shell を介さない。 */
	private async capture(node: NodeApis, command: string, args: string[], watch: (supervised: Supervised) => void): Promise<string | null> {
		let child;
		try {
			child = node.childProcess.spawn(command, args, {
				env: node.process.env,
				stdio: ['ignore', 'pipe', 'pipe'],
				detached: node.process.platform !== 'win32',
				windowsHide: true,
			});
		} catch {
			return null;
		}
		const supervised = supervise(groupKill(node, child), windowTimers, SHELL_LOOKUP_TIMEOUT_MS);
		watch(supervised);
		const outcome = await supervised.done;
		return outcome.kind === 'exited' ? outcome.stdout : null;
	}
}

/** 子プロセスの終わり方 → Ask の終わり方。 */
function askOutcome(outcome: ChildOutcome, timeoutMs: number): AskOutcome {
	switch (outcome.kind) {
		case 'cancelled':
			return { kind: 'cancelled' };
		case 'timedOut':
			return { kind: 'failed', reason: claudeTimedOut(Math.round(timeoutMs / 1000)) };
		case 'failed':
			return { kind: 'failed', reason: `Claude Code could not be started: ${outcome.message}` };
		case 'exited': {
			const answer = readClaudeOutput(outcome.stdout, outcome.code, outcome.stderr);
			return answer.ok
				? { kind: 'answer', answer: answer.answer, durationMs: answer.durationMs, costUsd: answer.costUsd }
				: { kind: 'failed', reason: answer.reason };
		}
	}
}

/** 答えを待つ長さ。テストの環境変数があればそれ（正の整数のときだけ）。 */
function askTimeoutMs(node: NodeApis): number {
	const override = Number(node.process.env[TIMEOUT_OVERRIDE_ENV]);
	return Number.isInteger(override) && override > 0 ? override : ASK_TIMEOUT_MS;
}

/** ファイルがあり、実行できるか。 */
function runnable(node: NodeApis, file: string): boolean {
	try {
		if (!node.fs.statSync(file).isFile()) return false;
		node.fs.accessSync(file, node.fs.constants.X_OK);
		return true;
	} catch {
		return false;
	}
}

/** 組（プロセスグループ）ごと止める子プロセス。組が無ければ（Windows・起動の失敗）その子だけを止める。 */
function groupKill(node: NodeApis, child: import('child_process').ChildProcess): ChildLike {
	return {
		stdout: child.stdout,
		stderr: child.stderr,
		on: (event: 'exit' | 'close' | 'error', listener: ((code: number | null) => void) | ((error: Error) => void)) => child.on(event, listener),
		kill: (signal) => {
			if (node.process.platform !== 'win32' && child.pid !== undefined) {
				try {
					node.process.kill(-child.pid, signal);
					return true;
				} catch {
					// 組が無い（もう終わった）ときは、下でその子だけに送る。
				}
			}
			return child.kill(signal);
		},
	};
}

/** 一時フォルダを消す。消せなくても（Windows で使用中など）Ask の答えは変えない。 */
function removeFolder(node: NodeApis, dir: string): void {
	try {
		node.fs.rmSync(dir, { recursive: true, force: true });
	} catch {
		// 一時フォルダの中なので、OS の片付けに任せる。
	}
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => window.setTimeout(resolve, ms));
}
