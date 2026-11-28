import { App, Component, MarkdownRenderer } from 'obsidian';
import { toCodeBlock } from './core/generate';

const PENDING = 'easy-mermaid-preview-pending';

/**
 * Mermaid テキストを要素に描く口。描画エンジンはこの向こうに置き、GUI は知らない。
 * MVP は Obsidian 標準の描画（1.15 以降は Pele）に ```mermaid ブロックとして渡す。
 */
export class MermaidPreview {
	/** 表示中の図。新しい図が描けて差し替えるまで、片付けない。 */
	private shown: Component | null = null;
	/** 描いている途中の図。次の描画が始まったら捨てる。 */
	private pending: Component | null = null;

	constructor(private readonly app: App, private readonly el: HTMLElement) {}

	/** 描けなければ、その描画がまだ最新のときだけ知らせる。失敗を呼び手に投げない。 */
	async render(source: string): Promise<void> {
		this.pending?.unload();
		const component = new Component();
		component.load();
		this.pending = component;
		// 描いている間は前の図を見せ、新しい図は隠して重ねておく。Mermaid は DOM に付いた要素で大きさを測るので、外した要素には描かない。
		const target = this.el.createDiv({ cls: PENDING });
		try {
			await MarkdownRenderer.render(this.app, toCodeBlock(source), target, '', component);
		} catch {
			target.remove();
			if (this.pending === component) this.showMessage('Could not draw the preview.');
			return;
		}
		if (this.pending !== component) {
			target.remove();
			return;
		}
		this.pending = null;
		this.shown?.unload();
		this.shown = component;
		target.removeClass(PENDING);
		for (const child of Array.from(this.el.children)) {
			if (child !== target) child.remove();
		}
	}

	showMessage(message: string): void {
		this.unload();
		this.el.createDiv({ cls: 'easy-mermaid-preview-message', text: message });
	}

	unload(): void {
		this.pending?.unload();
		this.shown?.unload();
		this.pending = null;
		this.shown = null;
		this.el.empty();
	}
}
