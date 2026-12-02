import { aiPrompt } from './ai-prompt';
import type { DiagramDefinition } from './diagram';
import { claudeTimedOut } from './notices';

/**
 * 「Ask Claude Code for a diagram」が手元の Claude Code（`claude -p`）を呼ぶときの、Obsidian にも Node にも依存しない部分。
 * 子プロセスを起こすのは src/claude-code.ts（Node を触る唯一のモジュール）。
 */

/**
 * `claude` に渡す引数（この順と値のまま）。依頼文は標準入力で渡す。
 * - `--tools ""`：道具を全部切る（ファイルもシェルも触らせない）。`--strict-mcp-config`：利用者の MCP サーバーを読まない。
 * - `--permission-prompts none`：許可を聞く場面は全部断る（誰も答えないので）。`--no-session-persistence`：会話を残さない。
 * - `--setting-sources ""` と `--settings {"disableAllHooks":true}`：利用者の設定と hooks を読まない（二重にする）。
 *   `user` に戻すと、利用者の hooks が -p でも動く。`--bare` は OAuth と keychain を読まなくなり、サブスクの認証が通らない。
 */
export const CLAUDE_CODE_ARGS: readonly string[] = [
	'-p',
	'--output-format', 'json',
	'--tools', '',
	'--strict-mcp-config',
	'--permission-prompts', 'none',
	'--no-session-persistence',
	'--setting-sources', '',
	'--settings', '{"disableAllHooks":true}',
];

/** 答えを待つ長さ。設定にしない（2026-12-02 の決定）。 */
export const ASK_TIMEOUT_MS = 120_000;

/** SIGTERM を送ってから SIGKILL を送るまで。 */
export const KILL_GRACE_MS = 2_000;

/**
 * 子プロセスが終わってから、出力の口が閉じるのを待つ長さ。シェルの設定ファイルが裏で起こした物が口を握ったままだと
 * 'close' が来ないので、ここまで待ったら、それまでに読めた出力で答える。
 */
export const OUTPUT_DRAIN_MS = 500;

/** claude の場所をログインシェルに聞くのを諦めるまで。 */
export const SHELL_LOOKUP_TIMEOUT_MS = 3_000;

/** ログインシェルに渡す 1 行。最後の 2 行（claude の場所・空行・PATH）だけを読み、起動メッセージは無視する。 */
export const SHELL_LOOKUP_SCRIPT = 'command -v claude; printf "\\n%s\\n" "$PATH"';

/** 子プロセスに渡す環境変数（Obsidian の物を丸ごと渡さない）。 */
export const CHILD_ENV_KEYS: readonly string[] = ['HOME', 'PATH', 'LANG', 'TMPDIR', 'USER'];

/** 依頼文：Copy AI prompt と同じ依頼文の最後の行（「Describe the diagram you want: 」）に、利用者の言葉を続ける。 */
export function askPrompt(definition: DiagramDefinition, direction: string, request: string): string {
	return `${aiPrompt(definition, direction)}${request.trim()}`;
}

/** ログインシェルが答えた claude の場所と PATH。どちらも、読めなければ null。 */
export interface ShellLookup {
	claude: string | null;
	path: string | null;
}

/**
 * `SHELL_LOOKUP_SCRIPT` の出力を読む。最後の 2 行（空行と PATH）と、その上の `command -v claude` の答えを使う。
 * それより上（シェルの起動メッセージ）は見ない。PATH の後ろにログアウトのときの出力が付いても読めるよう、下から「空行の次の、PATH らしい行」を探す。
 * claude が無いときや、エイリアス（`alias claude=…`）のときは、絶対パスでないので null。
 */
export function readShellLookup(stdout: string): ShellLookup {
	const lines = stdout.replace(/\r\n/g, '\n').split('\n').map((line) => line.trim());
	for (let i = lines.length - 1; i >= 1; i--) {
		const path = lines[i] ?? '';
		if (lines[i - 1] !== '' || !looksLikePath(path)) continue;
		const claude = i >= 2 ? lines[i - 2] ?? '' : '';
		return { claude: claude.startsWith('/') ? claude : null, path };
	}
	return { claude: null, path: null };
}

/** `/usr/bin:/bin` のような PATH の行か（絶対パスのフォルダを 1 つは含む。`node_modules/.bin` のような相対のフォルダが混じってもよい）。 */
function looksLikePath(line: string): boolean {
	return line.split(':').some((folder) => folder.startsWith('/'));
}

/** 自動で探すとき、ログインシェルの次に見る場所（この順）。 */
export function claudeCandidates(home: string): string[] {
	return [
		`${home}/.local/bin/claude`,
		'/opt/homebrew/bin/claude',
		'/usr/local/bin/claude',
		`${home}/.npm-global/bin/claude`,
		`${home}/.claude/local/claude`,
	];
}

/**
 * `where claude`（Windows）の答え。`.exe` があればそれ、無ければ最初の行。
 * npm 版の `claude`（拡張子なし）と `claude.cmd` は shell を介さないと起こせないので、Windows の npm 版は動かない（0.3.0 は Mac だけを確かめる）。
 */
export function readWhere(stdout: string): string | null {
	const lines = stdout.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '');
	return lines.find((line) => line.toLowerCase().endsWith('.exe')) ?? lines[0] ?? null;
}

/** パスのフォルダの部分（`/a/b/claude` → `/a/b`）。区切りが `/` でも `\` でも読む。 */
export function folderOf(file: string): string {
	const cut = Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\'));
	return cut <= 0 ? file.slice(0, cut + 1) : file.slice(0, cut);
}

/**
 * 子プロセスの PATH。ログインシェルの PATH があればそれ。無ければ、足すフォルダ（claude のフォルダと候補のフォルダ）を
 * Obsidian の PATH の前に置く（npm 版の claude の起動スクリプトが node を見つけられるように）。同じフォルダは 1 度だけ。
 */
export function childPath(shellPath: string | null, folders: readonly string[], obsidianPath: string, delimiter: string): string {
	if (shellPath) return shellPath;
	const all = [...folders, ...obsidianPath.split(delimiter)].filter((folder) => folder !== '');
	return [...new Set(all)].join(delimiter);
}

/** 子プロセスの環境変数：`CHILD_ENV_KEYS` だけ。PATH は `childPath` で作った物。 */
export function childEnv(source: Readonly<Record<string, string | undefined>>, path: string): Record<string, string> {
	const env: Record<string, string> = {};
	for (const key of CHILD_ENV_KEYS) {
		const value = key === 'PATH' ? path : source[key];
		if (value !== undefined && value !== '') env[key] = value;
	}
	return env;
}

/** Claude Code の答え。成功なら `result` の文字列と、あれば秒と費用。 */
export type ClaudeAnswer
	= | { ok: true; answer: string; durationMs: number | null; costUsd: number | null }
		| { ok: false; reason: string };

/**
 * `claude -p --output-format json` の標準出力を読む。`is_error` が true・終わりの番号が 0 でない・JSON として読めない、のどれかなら失敗。
 * 失敗の理由は `is_error` の `result` の文、無ければ標準エラーの末尾（1〜2 行）。
 */
export function readClaudeOutput(stdout: string, exitCode: number | null, stderr: string): ClaudeAnswer {
	const tail = stderrTail(stderr);
	const parsed = lastJson(stdout);
	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
		if (tail) return { ok: false, reason: tail };
		return { ok: false, reason: exitCode !== 0 && exitCode !== null ? `Claude Code exited with code ${exitCode}.` : 'Claude Code’s output could not be read.' };
	}
	const output = parsed as Record<string, unknown>;
	const result = typeof output.result === 'string' ? output.result.trim() : '';
	if (output.is_error === true || exitCode !== 0) {
		return { ok: false, reason: result || tail || `Claude Code exited with code ${exitCode ?? 'unknown'}.` };
	}
	if (typeof output.result !== 'string') return { ok: false, reason: 'Claude Code’s answer had no text.' };
	return { ok: true, answer: output.result, durationMs: finiteNumber(output.duration_ms), costUsd: finiteNumber(output.total_cost_usd) };
}

/**
 * 標準出力の JSON。全体が読めなければ、`{` で始まる最後の行から終わりまでを読む
 * （Claude Code が JSON の前に、更新の知らせなどを書いても答えを捨てない）。
 */
function lastJson(stdout: string): unknown {
	const text = stdout.trim();
	try {
		return JSON.parse(text);
	} catch {
		const start = text.lastIndexOf('\n{');
		if (start < 0) return undefined;
		try {
			return JSON.parse(text.slice(start + 1));
		} catch {
			return undefined;
		}
	}
}

/** 標準エラーの最後の 2 行（空行を除く）。 */
export function stderrTail(stderr: string): string {
	return stderr.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '').slice(-2).join('\n');
}

function finiteNumber(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** 答えが来たときの Notice：「Claude Code answered in 23 s.」。費用の数字があれば「 ($0.0123)」を添える。 */
export function answeredNotice(durationMs: number, costUsd: number | null): string {
	const seconds = Math.max(1, Math.round(durationMs / 1000));
	const cost = costUsd === null ? '' : ` ($${costUsd < 0.01 ? costUsd.toFixed(4) : costUsd.toFixed(2)})`;
	return `Claude Code answered in ${seconds} s${cost}.`;
}

/** 子プロセスのうち、見張りに要る所だけ（テストでは偽物を渡す）。 */
export interface ChildLike {
	readonly stdout: { on(event: 'data', listener: (chunk: unknown) => void): unknown } | null;
	readonly stderr: { on(event: 'data', listener: (chunk: unknown) => void): unknown } | null;
	on(event: 'exit' | 'close', listener: (code: number | null) => void): unknown;
	on(event: 'error', listener: (error: Error) => void): unknown;
	kill(signal: 'SIGTERM' | 'SIGKILL'): unknown;
}

/** 時計（Obsidian では window.setTimeout。テストでは偽物）。 */
export interface Timers {
	setTimeout(callback: () => void, ms: number): number;
	clearTimeout(id: number): void;
}

/** 子プロセスの終わり方。 */
export type ChildOutcome
	= | { kind: 'exited'; code: number | null; stdout: string; stderr: string }
		| { kind: 'failed'; message: string }
		| { kind: 'timedOut' }
		| { kind: 'cancelled' };

/** 見張っている子プロセス。`stop` は何度呼んでもよい（終わった後は何もしない）。 */
export interface Supervised {
	readonly done: Promise<ChildOutcome>;
	stop(): void;
}

/**
 * 子プロセスを見張る：出力を集め、`timeoutMs` で止め、`stop()` でも止める。
 * 止めるときは SIGTERM を送り、`KILL_GRACE_MS` 後に SIGKILL を送る（子プロセスが終わっていても。組ごとに止めるため）。
 * 時間切れ・キャンセルは、子プロセスが本当に終わるのを待たずに答える（後片付けは呼ぶ側が `exit` を待つ）。
 * 出力はバイトのまま UTF-8 として続けて読む（読みの境目で割れた文字を壊さない）。
 */
export function supervise(child: ChildLike, timers: Timers, timeoutMs: number): Supervised & { readonly exit: Promise<void> } {
	let settled = false;
	let exited = false;
	let drainTimer: number | null = null;
	let resolveDone!: (outcome: ChildOutcome) => void;
	let resolveExit!: () => void;
	const done = new Promise<ChildOutcome>((resolve) => {
		resolveDone = resolve;
	});
	const exit = new Promise<void>((resolve) => {
		resolveExit = resolve;
	});
	const stdout = collector();
	const stderr = collector();
	child.stdout?.on('data', stdout.add);
	child.stderr?.on('data', stderr.add);

	const finish = (outcome: ChildOutcome) => {
		if (settled) return;
		settled = true;
		timers.clearTimeout(timeout);
		if (drainTimer !== null) timers.clearTimeout(drainTimer);
		resolveDone(outcome);
	};
	const finishExited = (code: number | null) => finish({ kind: 'exited', code, stdout: stdout.text(), stderr: stderr.text() });
	const markExited = () => {
		if (exited) return;
		exited = true;
		resolveExit();
	};
	// SIGKILL は、SIGTERM で子プロセス自身が終わっても送る（`kill` は組ごとに送るので、子が起こして SIGTERM を無視した物も残さない）。
	const terminate = (outcome: ChildOutcome) => {
		if (settled) return;
		finish(outcome);
		if (exited) return;
		child.kill('SIGTERM');
		timers.setTimeout(() => child.kill('SIGKILL'), KILL_GRACE_MS);
	};

	const timeout = timers.setTimeout(() => terminate({ kind: 'timedOut' }), timeoutMs);
	child.on('exit', (code) => {
		markExited();
		if (!settled && drainTimer === null) drainTimer = timers.setTimeout(() => finishExited(code), OUTPUT_DRAIN_MS);
	});
	child.on('close', (code) => {
		finishExited(code);
		markExited();
	});
	child.on('error', (error) => {
		finish({ kind: 'failed', message: error.message });
		markExited();
	});
	return { done, exit, stop: () => terminate({ kind: 'cancelled' }) };
}

/** 出力の塊を集める。文字列はそのまま、バイト（Buffer）は UTF-8 として続けて読む。 */
function collector(): { add: (chunk: unknown) => void; text: () => string } {
	const decoder = new TextDecoder();
	let text = '';
	return {
		add: (chunk) => {
			text += chunk instanceof Uint8Array ? decoder.decode(chunk, { stream: true }) : String(chunk);
		},
		text: () => text + decoder.decode(),
	};
}

/** Ask の終わり方。 */
export type AskOutcome
	= | { kind: 'answer'; answer: string; durationMs: number | null; costUsd: number | null }
		| { kind: 'failed'; reason: string }
		| { kind: 'notFound'; reason: string }
		| { kind: 'cancelled' };

/** 子プロセスの終わり方 → Ask の終わり方。 */
export function toAskOutcome(outcome: ChildOutcome, timeoutMs: number): AskOutcome {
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

/**
 * 覚えた claude の場所を捨てて、次の Ask で探し直すか。起こせなかった（動いた・消えた）か、起こしたがシェルが
 * 「見つからない・実行できない」（126・127。覚えた PATH に node が無い npm 版など）で終わったときだけ。
 * Claude Code 自身の失敗（使用量の上限など）や時間切れでは、場所は正しいので探し直さない。
 */
export function shouldLookAgain(outcome: ChildOutcome): boolean {
	return outcome.kind === 'failed' || (outcome.kind === 'exited' && (outcome.code === 126 || outcome.code === 127));
}

/** 設定のパスの頭の `~/`（と `~` だけ）を、ホームのフォルダにする。`~user/` は変えない。 */
export function expandHome(file: string, home: string): string {
	return file === '~' || file.startsWith('~/') ? `${home}${file.slice(1)}` : file;
}
