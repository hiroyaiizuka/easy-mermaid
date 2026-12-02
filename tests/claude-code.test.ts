import { beforeEach, describe, expect, it } from 'vitest';
import { aiPrompt, PROMPT_REQUEST } from '../src/core/ai-prompt';
import {
	expandHome,
	OUTPUT_DRAIN_MS,
	shouldLookAgain,
	toAskOutcome,
	answeredNotice, ASK_TIMEOUT_MS, askPrompt, childEnv, type ChildLike, childPath, CLAUDE_CODE_ARGS, claudeCandidates, folderOf, KILL_GRACE_MS, readClaudeOutput,
	readShellLookup, readWhere, SHELL_LOOKUP_SCRIPT, SHELL_LOOKUP_TIMEOUT_MS, stderrTail, supervise, type Timers,
} from '../src/core/claude-code';
import { diagramDefinition } from '../src/core/diagrams';

// 「Ask Claude Code for a diagram」の、Node に依存しない部分。子プロセスは偽物で試す（本物の claude は起動しない）。

describe('CLAUDE_CODE_ARGS', () => {
	it('is exactly the decided command line, in order, with empty values as their own arguments', () => {
		expect(CLAUDE_CODE_ARGS).toEqual([
			'-p',
			'--output-format', 'json',
			'--tools', '',
			'--strict-mcp-config',
			'--permission-prompts', 'none',
			'--no-session-persistence',
			'--setting-sources', '',
			'--settings', '{"disableAllHooks":true}',
		]);
	});

	it('never loads the user settings (hooks) and never uses --bare', () => {
		const sources = CLAUDE_CODE_ARGS[CLAUDE_CODE_ARGS.indexOf('--setting-sources') + 1];
		expect(sources).toBe('');
		expect(JSON.parse(CLAUDE_CODE_ARGS[CLAUDE_CODE_ARGS.indexOf('--settings') + 1] ?? '')).toEqual({ disableAllHooks: true });
		expect(CLAUDE_CODE_ARGS).not.toContain('--bare');
	});

	it('waits 120 s, kills 2 s after SIGTERM, and gives the login shell 3 s', () => {
		expect([ASK_TIMEOUT_MS, KILL_GRACE_MS, SHELL_LOOKUP_TIMEOUT_MS]).toEqual([120_000, 2_000, 3_000]);
		expect(SHELL_LOOKUP_SCRIPT).toBe('command -v claude; printf "\\n%s\\n" "$PATH"');
	});
});

describe('askPrompt', () => {
	it('is the Copy AI prompt prompt with the request after its last line', () => {
		const definition = diagramDefinition('flowchart');
		const prompt = askPrompt(definition, 'LR', '  a login flow \n');
		expect(prompt).toBe(`${aiPrompt(definition, 'LR')}a login flow`);
		expect(prompt.endsWith(`${PROMPT_REQUEST}a login flow`)).toBe(true);
	});
});

describe('readShellLookup', () => {
	it('reads the claude path and PATH from the last lines', () => {
		expect(readShellLookup('/Users/me/.local/bin/claude\n\n/usr/bin:/bin\n')).toEqual({ claude: '/Users/me/.local/bin/claude', path: '/usr/bin:/bin' });
	});

	it('ignores what the shell prints while it starts', () => {
		const output = ['Last login: Tue Dec  2 09:00:00 on ttys001', 'Welcome!', '/opt/homebrew/bin/claude', '', '/opt/homebrew/bin:/usr/bin'].join('\n');
		expect(readShellLookup(`${output}\n`)).toEqual({ claude: '/opt/homebrew/bin/claude', path: '/opt/homebrew/bin:/usr/bin' });
	});

	it('keeps PATH when claude was not found, even after a startup message', () => {
		expect(readShellLookup('\n/usr/bin:/bin\n')).toEqual({ claude: null, path: '/usr/bin:/bin' });
		expect(readShellLookup('Welcome!\n\n/usr/bin:/bin\n')).toEqual({ claude: null, path: '/usr/bin:/bin' });
	});

	it('does not take an alias for a path', () => {
		expect(readShellLookup('alias claude=\'~/x/claude\'\n\n/usr/bin\n')).toEqual({ claude: null, path: '/usr/bin' });
	});

	it('reads nothing from empty or cut-off output (a shell that timed out)', () => {
		expect(readShellLookup('')).toEqual({ claude: null, path: null });
		expect(readShellLookup('Welcome!\n')).toEqual({ claude: null, path: null });
		expect(readShellLookup('/opt/homebrew/bin/claude\n')).toEqual({ claude: null, path: null });
	});

	it('reads past what the shell prints when it logs out', () => {
		expect(readShellLookup('/a/claude\n\n/a:/usr/bin\nBye!\n')).toEqual({ claude: '/a/claude', path: '/a:/usr/bin' });
		expect(readShellLookup('\n/usr/bin\n\u001b[H\u001b[2J')).toEqual({ claude: null, path: '/usr/bin' });
		expect(readShellLookup('/a/claude\n\n/a:/usr/bin\n\nSee you\n')).toEqual({ claude: '/a/claude', path: '/a:/usr/bin' });
	});

	it('keeps a PATH with a relative folder in it', () => {
		expect(readShellLookup('/n/claude\n\nnode_modules/.bin:~/bin:/n:/usr/bin\n')).toEqual({ claude: '/n/claude', path: 'node_modules/.bin:~/bin:/n:/usr/bin' });
	});

	it('reads Windows line ends', () => {
		expect(readShellLookup('/a/claude\r\n\r\n/a:/b\r\n')).toEqual({ claude: '/a/claude', path: '/a:/b' });
	});
});

describe('claudeCandidates', () => {
	it('looks in the usual places, in order', () => {
		expect(claudeCandidates('/Users/me')).toEqual([
			'/Users/me/.local/bin/claude',
			'/opt/homebrew/bin/claude',
			'/usr/local/bin/claude',
			'/Users/me/.npm-global/bin/claude',
			'/Users/me/.claude/local/claude',
		]);
	});
});

describe('readWhere', () => {
	it('takes the .exe `where claude` prints, or else the first path', () => {
		expect(readWhere('C:\\npm\\claude\r\nC:\\npm\\claude.cmd\r\nC:\\Users\\me\\.local\\bin\\claude.exe\r\n')).toBe('C:\\Users\\me\\.local\\bin\\claude.exe');
		expect(readWhere('C:\\npm\\claude\r\nC:\\npm\\claude.cmd\r\n')).toBe('C:\\npm\\claude');
		expect(readWhere('')).toBeNull();
	});
});

describe('childPath and childEnv', () => {
	it('uses the login shell PATH as it is', () => {
		expect(childPath('/s/bin:/usr/bin', ['/x'], '/usr/bin', ':')).toBe('/s/bin:/usr/bin');
	});

	it('otherwise puts the claude and candidate folders before Obsidian’s PATH, once each', () => {
		expect(childPath(null, ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'], '/usr/bin:/bin', ':')).toBe('/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin');
	});

	it('passes only HOME, PATH, LANG, TMPDIR and USER', () => {
		const source = { HOME: '/Users/me', PATH: '/obsidian', LANG: 'ja_JP.UTF-8', TMPDIR: '/tmp/x', USER: 'me', ANTHROPIC_API_KEY: 'secret', ELECTRON_RUN_AS_NODE: '1', SHELL: '/bin/zsh' };
		expect(childEnv(source, '/a:/b')).toEqual({ HOME: '/Users/me', PATH: '/a:/b', LANG: 'ja_JP.UTF-8', TMPDIR: '/tmp/x', USER: 'me' });
		expect(childEnv({ HOME: '/h' }, '/p')).toEqual({ HOME: '/h', PATH: '/p' });
	});

	it('finds the folder of a path', () => {
		expect(folderOf('/opt/homebrew/bin/claude')).toBe('/opt/homebrew/bin');
		expect(folderOf('/claude')).toBe('/');
		expect(folderOf('C:\\npm\\claude.cmd')).toBe('C:\\npm');
	});
});

describe('readClaudeOutput', () => {
	const success = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, duration_ms: 23_456, total_cost_usd: 0.0123, result: '```mermaid\nflowchart TB\n```' });

	it('returns the result text, the time and the cost', () => {
		expect(readClaudeOutput(`${success}\n`, 0, '')).toEqual({ ok: true, answer: '```mermaid\nflowchart TB\n```', durationMs: 23_456, costUsd: 0.0123 });
	});

	it('leaves the time and cost out when they are missing', () => {
		expect(readClaudeOutput(JSON.stringify({ is_error: false, result: 'x' }), 0, '')).toEqual({ ok: true, answer: 'x', durationMs: null, costUsd: null });
	});

	it('fails with the result text when is_error is true', () => {
		const output = JSON.stringify({ is_error: true, result: 'Credit balance is too low' });
		expect(readClaudeOutput(output, 1, 'ignored')).toEqual({ ok: false, reason: 'Credit balance is too low' });
		expect(readClaudeOutput(output, 0, '')).toEqual({ ok: false, reason: 'Credit balance is too low' });
	});

	it('fails with the end of stderr when the output is not JSON', () => {
		expect(readClaudeOutput('not json', 1, 'line 1\nline 2\n\nInvalid API key · Please run /login\n')).toEqual({ ok: false, reason: 'line 2\nInvalid API key · Please run /login' });
	});

	it('fails on empty or broken output with the exit code', () => {
		expect(readClaudeOutput('', 2, '')).toEqual({ ok: false, reason: 'Claude Code exited with code 2.' });
		expect(readClaudeOutput('{"result": "x"', 0, '')).toEqual({ ok: false, reason: 'Claude Code’s output could not be read.' });
		expect(readClaudeOutput('[]', 0, '')).toEqual({ ok: false, reason: 'Claude Code’s output could not be read.' });
	});

	it('fails when the exit code is not 0, even with a result', () => {
		expect(readClaudeOutput(JSON.stringify({ is_error: false, result: '' }), 3, 'boom')).toEqual({ ok: false, reason: 'boom' });
	});

	it('fails when the result is not text', () => {
		expect(readClaudeOutput(JSON.stringify({ is_error: false, result: 3 }), 0, '')).toEqual({ ok: false, reason: 'Claude Code’s answer had no text.' });
	});

	it('reads the JSON after a notice printed before it', () => {
		const output = `A new version of Claude Code is available.\n${JSON.stringify({ is_error: false, result: 'x' })}\n`;
		expect(readClaudeOutput(output, 0, '')).toEqual({ ok: true, answer: 'x', durationMs: null, costUsd: null });
	});

	it('keeps the last two lines of stderr', () => {
		expect(stderrTail('a\nb\nc\n')).toBe('b\nc');
	});
});

describe('answeredNotice', () => {
	it('says the seconds, and the cost when there is a number', () => {
		expect(answeredNotice(23_456, null)).toBe('Claude Code answered in 23 s.');
		expect(answeredNotice(23_456, 0.0123)).toBe('Claude Code answered in 23 s ($0.01).');
		expect(answeredNotice(400, 0.0042)).toBe('Claude Code answered in 1 s ($0.0042).');
	});
});

/** 偽の子プロセス。出力を流し、終わらせ、送られたシグナルを覚える。 */
class FakeChild implements ChildLike {
	readonly signals: string[] = [];
	private readonly listeners: Record<string, ((value: never) => void)[]> = {};
	private readonly out: ((chunk: unknown) => void)[] = [];
	private readonly err: ((chunk: unknown) => void)[] = [];
	readonly stdout = { on: (_: 'data', listener: (chunk: unknown) => void) => this.out.push(listener) };
	readonly stderr = { on: (_: 'data', listener: (chunk: unknown) => void) => this.err.push(listener) };

	constructor(private readonly exitOn: readonly string[] = ['SIGTERM', 'SIGKILL']) {}

	on(event: 'exit' | 'close' | 'error', listener: ((code: number | null) => void) | ((error: Error) => void)): void {
		(this.listeners[event] ??= []).push(listener);
	}

	kill(signal: 'SIGTERM' | 'SIGKILL'): void {
		this.signals.push(signal);
		if (this.exitOn.includes(signal)) this.close(null);
	}

	write(out: string | Uint8Array, err = ''): void {
		this.out.forEach((listener) => listener(out));
		if (err) this.err.forEach((listener) => listener(err));
	}

	/** 終わり、出力の口も閉じる（ふつうの終わり方）。 */
	close(code: number | null): void {
		this.exitOnly(code);
		(this.listeners.close ?? []).forEach((listener) => (listener as (code: number | null) => void)(code));
	}

	/** 終わったが、出力の口はほかの物が握ったまま（'close' が来ない）。 */
	exitOnly(code: number | null): void {
		(this.listeners.exit ?? []).forEach((listener) => (listener as (code: number | null) => void)(code));
	}

	fail(message: string): void {
		(this.listeners.error ?? []).forEach((listener) => (listener as (error: Error) => void)(new Error(message)));
	}
}

describe('supervise', () => {
	/** 偽の時計。`advance` で進めた分だけ、期限の来た物を順に呼ぶ。 */
	class FakeClock implements Timers {
		private now = 0;
		private next = 1;
		private readonly pending = new Map<number, { at: number; callback: () => void }>();

		setTimeout(callback: () => void, ms: number): number {
			const id = this.next++;
			this.pending.set(id, { at: this.now + ms, callback });
			return id;
		}

		clearTimeout(id: number): void {
			this.pending.delete(id);
		}

		advance(ms: number): void {
			const until = this.now + ms;
			for (;;) {
				const due = [...this.pending.entries()].filter(([, timer]) => timer.at <= until).sort(([, a], [, b]) => a.at - b.at)[0];
				if (!due) break;
				const [id, timer] = due;
				this.pending.delete(id);
				this.now = timer.at;
				timer.callback();
			}
			this.now = until;
		}
	}

	let clock: FakeClock;
	let timers: FakeClock;

	beforeEach(() => {
		clock = new FakeClock();
		timers = clock;
	});

	it('collects the output of a child that ends by itself, and sends no signal', async () => {
		const child = new FakeChild();
		const run = supervise(child, timers, ASK_TIMEOUT_MS);
		child.write('{"result":', 'warn\n');
		child.write('"x"}');
		child.close(0);
		await expect(run.done).resolves.toEqual({ kind: 'exited', code: 0, stdout: '{"result":"x"}', stderr: 'warn\n' });
		await run.exit;
		clock.advance(ASK_TIMEOUT_MS * 2);
		expect(child.signals).toEqual([]);
	});

	it('sends SIGTERM when the time runs out', async () => {
		const child = new FakeChild();
		const run = supervise(child, timers, ASK_TIMEOUT_MS);
		clock.advance(ASK_TIMEOUT_MS - 1);
		expect(child.signals).toEqual([]);
		clock.advance(1);
		await expect(run.done).resolves.toEqual({ kind: 'timedOut' });
		expect(child.signals).toEqual(['SIGTERM']);
		await run.exit;
	});

	it('sends SIGKILL 2 s later when SIGTERM did not end it', async () => {
		const child = new FakeChild(['SIGKILL']);
		const run = supervise(child, timers, ASK_TIMEOUT_MS);
		clock.advance(ASK_TIMEOUT_MS);
		await expect(run.done).resolves.toEqual({ kind: 'timedOut' });
		clock.advance(KILL_GRACE_MS - 1);
		expect(child.signals).toEqual(['SIGTERM']);
		clock.advance(1);
		expect(child.signals).toEqual(['SIGTERM', 'SIGKILL']);
		await run.exit;
	});

	it('stops on Cancel with SIGTERM, then SIGKILL, and answers cancelled', async () => {
		const child = new FakeChild(['SIGKILL']);
		const run = supervise(child, timers, ASK_TIMEOUT_MS);
		run.stop();
		run.stop();
		await expect(run.done).resolves.toEqual({ kind: 'cancelled' });
		expect(child.signals).toEqual(['SIGTERM']);
		clock.advance(KILL_GRACE_MS);
		expect(child.signals).toEqual(['SIGTERM', 'SIGKILL']);
		// 時間切れの時計は止まっている（2 度目の SIGTERM は無い）。
		clock.advance(ASK_TIMEOUT_MS);
		expect(child.signals).toEqual(['SIGTERM', 'SIGKILL']);
	});

	it('still sends SIGKILL to the group 2 s after SIGTERM ended the child, for what it started', async () => {
		const child = new FakeChild();
		const run = supervise(child, timers, ASK_TIMEOUT_MS);
		run.stop();
		await run.exit;
		clock.advance(KILL_GRACE_MS - 1);
		expect(child.signals).toEqual(['SIGTERM']);
		clock.advance(1);
		expect(child.signals).toEqual(['SIGTERM', 'SIGKILL']);
	});

	it('does nothing when stopped after it ended', async () => {
		const child = new FakeChild();
		const run = supervise(child, timers, ASK_TIMEOUT_MS);
		child.close(0);
		run.stop();
		await expect(run.done).resolves.toMatchObject({ kind: 'exited' });
		expect(child.signals).toEqual([]);
	});

	it('answers failed when the child could not be started', async () => {
		const child = new FakeChild();
		const run = supervise(child, timers, ASK_TIMEOUT_MS);
		child.fail('spawn claude ENOENT');
		await expect(run.done).resolves.toEqual({ kind: 'failed', message: 'spawn claude ENOENT' });
		await run.exit;
		clock.advance(ASK_TIMEOUT_MS);
		expect(child.signals).toEqual([]);
	});

	it('keeps a character whole when it is split between two reads', async () => {
		const child = new FakeChild();
		const run = supervise(child, timers, ASK_TIMEOUT_MS);
		const bytes = new TextEncoder().encode('{"result":"ノード"}');
		// 「ノ」の 3 バイトの途中で切る。
		child.write(bytes.slice(0, 12));
		child.write(bytes.slice(12));
		child.close(0);
		await expect(run.done).resolves.toMatchObject({ stdout: '{"result":"ノード"}' });
	});

	it('answers with what it read when the process ended but something else holds its output open', async () => {
		const child = new FakeChild();
		const run = supervise(child, timers, ASK_TIMEOUT_MS);
		child.write('/a/claude\n\n/a:/usr/bin\n');
		child.exitOnly(0);
		await run.exit;
		clock.advance(OUTPUT_DRAIN_MS - 1);
		let answered = false;
		void run.done.then(() => {
			answered = true;
		});
		await Promise.resolve();
		expect(answered).toBe(false);
		clock.advance(1);
		await expect(run.done).resolves.toEqual({ kind: 'exited', code: 0, stdout: '/a/claude\n\n/a:/usr/bin\n', stderr: '' });
		clock.advance(ASK_TIMEOUT_MS);
		expect(child.signals, 'it already ended, so nothing is killed').toEqual([]);
	});
});

describe('toAskOutcome', () => {
	it('says how many seconds it waited, rounded', () => {
		expect(toAskOutcome({ kind: 'timedOut' }, 120_000)).toEqual({ kind: 'failed', reason: 'Claude Code did not answer within 120 s, so it was stopped.' });
		expect(toAskOutcome({ kind: 'timedOut' }, 1_500)).toEqual({ kind: 'failed', reason: 'Claude Code did not answer within 2 s, so it was stopped.' });
	});

	it('turns a start failure, an answer and a cancel into what the modal shows', () => {
		expect(toAskOutcome({ kind: 'failed', message: 'spawn claude ENOENT' }, 1)).toEqual({ kind: 'failed', reason: 'Claude Code could not be started: spawn claude ENOENT' });
		expect(toAskOutcome({ kind: 'exited', code: 0, stdout: JSON.stringify({ result: 'x' }), stderr: '' }, 1)).toEqual({ kind: 'answer', answer: 'x', durationMs: null, costUsd: null });
		expect(toAskOutcome({ kind: 'cancelled' }, 1)).toEqual({ kind: 'cancelled' });
	});
});

describe('shouldLookAgain', () => {
	it('looks for claude again only when it could not be started or run', () => {
		expect(shouldLookAgain({ kind: 'failed', message: 'ENOENT' })).toBe(true);
		expect(shouldLookAgain({ kind: 'exited', code: 127, stdout: '', stderr: 'env: node: No such file or directory' })).toBe(true);
		expect(shouldLookAgain({ kind: 'exited', code: 126, stdout: '', stderr: '' })).toBe(true);
		expect(shouldLookAgain({ kind: 'exited', code: 1, stdout: '{"is_error":true,"result":"Usage limit reached"}', stderr: '' })).toBe(false);
		expect(shouldLookAgain({ kind: 'timedOut' })).toBe(false);
		expect(shouldLookAgain({ kind: 'cancelled' })).toBe(false);
	});
});

describe('expandHome', () => {
	it('expands ~/ and ~ alone, and leaves other paths', () => {
		expect(expandHome('~/.local/bin/claude', '/Users/me')).toBe('/Users/me/.local/bin/claude');
		expect(expandHome('~', '/Users/me')).toBe('/Users/me');
		expect(expandHome('~bob/claude', '/Users/me')).toBe('~bob/claude');
		expect(expandHome('/opt/homebrew/bin/claude', '/Users/me')).toBe('/opt/homebrew/bin/claude');
	});
});
