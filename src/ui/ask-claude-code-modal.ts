import { App, ButtonComponent, DropdownComponent, Modal, Notice, Setting, TextAreaComponent } from 'obsidian';
import { NO_DIAGRAM, readAnswer } from '../core/ai-answer';
import { pickDirection } from '../core/diagram';
import { DIAGRAMS, diagramDefinition } from '../core/diagrams';
import { answeredNotice, askPrompt } from '../core/claude-code';
import { askingClaude, CLAUDE_FAILED, CLAUDE_NOT_RUN, LOOKING_FOR_CLAUDE, PLACE_LOST } from '../core/notices';
import type { AskOutcome, AskRun } from '../claude-code';
import type { OpenModal } from '../parts';
import type { MermaidPreview } from '../preview';
import { type AnswerActions, ChildModals, renderPreviewOnly, showReasons } from './preview-only';

/** このモーダルが Claude Code とクリップボードに頼む事（呼んだ側の src/ask-claude-code.ts が渡す）。 */
export interface AskDeps {
	/** 依頼文を Claude Code に渡す。`onAsking` は claude を起動した時に呼ばれる。 */
	ask(prompt: string, onAsking: () => void): AskRun;
	/** 依頼文を clipboard に置く（Copy AI prompt と同じ）。書けなければ逃げ道のモーダルを `openChild` でこのモーダルの上に重ねる。 */
	copyPrompt(prompt: string, openChild: OpenModal): void;
}

/**
 * 「Ask Claude Code for a diagram」のモーダル。図の種類と依頼の欄と「Ask」。
 * 押すと同じモーダルで経過秒と「Cancel」を見せ、答えが GUI で開ければ Insert のモーダルへ（このモーダルは閉じる）、
 * GUI の形でない Mermaid なら同じモーダルの中で Preview only（Paste と同じ画面）、失敗なら理由と「Copy prompt instead」。
 * ノートには直接入れない。
 */
export class AskClaudeCodeModal extends Modal {
	private typeDropdown!: DropdownComponent;
	private input!: TextAreaComponent;
	private askButton!: ButtonComponent;
	private statusEl!: HTMLElement;
	private failureEl!: HTMLElement;
	private run: AskRun | null = null;
	private ticker: number | null = null;
	private closed = false;
	private preview: MermaidPreview | null = null;
	private readonly children = new ChildModals();

	constructor(
		app: App,
		private readonly deps: AskDeps,
		private readonly defaultDirection: string,
		private readonly actions: AnswerActions,
		private readonly onClosed: () => void,
	) {
		super(app);
	}

	onOpen(): void {
		// Preview only の画面は Paste と同じ部品なので、見た目も Paste のモーダルの class で受ける。
		this.modalEl.addClass('easy-mermaid-paste-modal', 'easy-mermaid-ask-modal');
		this.setTitle('Ask Claude Code for a diagram');
		const { contentEl } = this;
		contentEl.createEl('p', {
			cls: 'setting-item-description',
			text: 'Describe the diagram you want. You check the answer here before it goes into the note.',
		});
		new Setting(contentEl).setName('Diagram type').addDropdown((dropdown) => {
			this.typeDropdown = dropdown;
			for (const definition of DIAGRAMS) dropdown.addOption(definition.id, definition.name);
			dropdown.setValue(DIAGRAMS[0].id);
		});
		this.input = new TextAreaComponent(contentEl)
			.setPlaceholder('A login flow: start, enter the password, check it, then sign in or show an error.')
			.onChange(() => this.update());
		this.input.inputEl.addClass('easy-mermaid-ask-input');
		this.input.inputEl.setAttribute('aria-label', 'Diagram request');
		this.statusEl = contentEl.createDiv({ cls: 'easy-mermaid-ask-status' });
		this.failureEl = contentEl.createDiv({ cls: 'easy-mermaid-ask-failure' });
		new Setting(contentEl)
			.addButton((button) => button.setButtonText('Cancel').onClick(() => {
				if (this.run) this.run.stop();
				else this.close();
			}))
			.addButton((button) => {
				this.askButton = button.setButtonText('Ask').setCta().onClick(() => void this.ask());
			});
		this.update();
		this.input.inputEl.focus();
	}

	onClose(): void {
		this.closed = true;
		this.run?.stop();
		this.stopTicker();
		this.children.close();
		this.preview?.unload();
		this.preview = null;
		this.contentEl.empty();
		this.onClosed();
	}

	private update(): void {
		const busy = this.run !== null;
		this.askButton.setDisabled(busy || this.input.getValue().trim() === '');
		this.typeDropdown.setDisabled(busy);
		this.input.setDisabled(busy);
	}

	private async ask(): Promise<void> {
		const request = this.input.getValue();
		if (this.run || request.trim() === '') return;
		const definition = diagramDefinition(this.typeDropdown.getValue());
		const prompt = askPrompt(definition, pickDirection(definition, this.defaultDirection), request);
		// 経過秒は claude を起こした時から数える（その前の、ログインシェルに聞く間は「Looking for Claude Code…」）。
		let started = Date.now();
		let asking = false;
		const tick = () => this.statusEl.setText(asking ? askingClaude(Math.floor((Date.now() - started) / 1000)) : LOOKING_FOR_CLAUDE);
		this.failureEl.empty();
		this.run = this.deps.ask(prompt, () => {
			asking = true;
			started = Date.now();
			tick();
		});
		this.update();
		tick();
		this.ticker = window.setInterval(tick, 1000);
		const outcome = await this.run.done;
		this.run = null;
		this.stopTicker();
		if (this.closed) return;
		this.statusEl.empty();
		this.update();
		this.show(outcome, prompt, Date.now() - started);
	}

	private show(outcome: AskOutcome, prompt: string, elapsedMs: number): void {
		switch (outcome.kind) {
			case 'cancelled':
				this.statusEl.setText('Cancelled.');
				return;
			case 'notFound':
				new Notice(outcome.reason);
				this.showFailure(CLAUDE_NOT_RUN, [outcome.reason], prompt);
				return;
			case 'failed':
				this.showFailure(CLAUDE_FAILED, [outcome.reason], prompt);
				return;
			case 'answer':
				break;
		}
		const answer = readAnswer(outcome.answer);
		switch (answer.kind) {
			case 'gui':
				// 開けなかった（待つ間にノートが差し替わり、入れる所を失った）ときは、答えを捨てずにここに残す。
				if (!this.actions.openInGui(answer.diagram)) {
					this.showFailure(CLAUDE_FAILED, [`${PLACE_LOST} Nothing was opened.`], prompt, outcome.answer);
					return;
				}
				break;
			case 'previewOnly':
				this.preview = renderPreviewOnly(this.app, this, answer.source, answer.problems.map((problem) => problem.message), this.actions, this.children);
				break;
			case 'invalid':
				this.showFailure(CLAUDE_FAILED, answer.reasons, prompt, outcome.answer);
				return;
			case 'empty':
				this.showFailure(CLAUDE_FAILED, [NO_DIAGRAM], prompt, outcome.answer);
				return;
		}
		new Notice(answeredNotice(outcome.durationMs ?? elapsedMs, outcome.costUsd));
	}

	/**
	 * 見出しと理由と「Copy prompt instead」。種類と依頼の欄は残し、もう一度「Ask」を押せる。
	 * Claude Code が答えたのに図として使えなかったときは、その答えも畳んで見せる（コピーして手で直せるように）。
	 */
	private showFailure(title: string, reasons: readonly string[], prompt: string, answer?: string): void {
		this.failureEl.empty();
		this.failureEl.createDiv({ cls: 'easy-mermaid-ask-failure-title', text: title });
		showReasons(this.failureEl.createDiv({ cls: 'easy-mermaid-paste-reasons mod-warning' }), reasons);
		if (answer !== undefined) {
			const details = this.failureEl.createEl('details', { cls: 'easy-mermaid-code' });
			details.createEl('summary', { text: 'The answer' });
			details.createEl('pre').createEl('code', { text: answer });
		}
		new Setting(this.failureEl)
			.setDesc('You can still send the same prompt to an AI yourself and paste the answer back.')
			.addButton((button) => button.setButtonText('Copy prompt instead').onClick(() => this.deps.copyPrompt(prompt, this.children.open)));
	}

	private stopTicker(): void {
		if (this.ticker !== null) window.clearInterval(this.ticker);
		this.ticker = null;
	}
}
