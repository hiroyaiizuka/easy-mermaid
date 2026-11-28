import { App, Component, MarkdownRenderer } from 'obsidian';
import { toCodeBlock } from './core/generate';

const PENDING = 'easy-mermaid-preview-pending';

/**
 * Mermaid テキストを要素に描く口。描画エンジンはこの向こうに置き、GUI は知らない。
 * MVP は Obsidian 標準の描画（1.15 以降は Pele）に ```mermaid ブロックとして渡す。
 */
export class MermaidPreview {
	private current: Component | null = null;

	constructor(private readonly app: App, private readonly el: HTMLElement) {}

	async render(source: string): Promise<void> {
		const component = this.replaceCurrent();
		// 描いている間は前の図を見せ、新しい図は隠して重ねておく。Mermaid は DOM に付いた要素で大きさを測るので、外した要素には描かない。
		const target = this.el.createDiv({ cls: PENDING });
		await MarkdownRenderer.render(this.app, toCodeBlock(source), target, '', component);
		if (this.current !== component) {
			target.remove();
			return;
		}
		target.removeClass(PENDING);
		for (const child of Array.from(this.el.children)) {
			if (child !== target) child.remove();
		}
	}

	showMessage(message: string): void {
		this.replaceCurrent();
		this.el.empty();
		this.el.createDiv({ cls: 'easy-mermaid-preview-message', text: message });
	}

	unload(): void {
		this.current?.unload();
		this.current = null;
		this.el.empty();
	}

	private replaceCurrent(): Component {
		this.current?.unload();
		const component = new Component();
		component.load();
		this.current = component;
		return component;
	}
}
