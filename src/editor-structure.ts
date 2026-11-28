import { ensureSyntaxTree, indentUnit, language, type syntaxTree } from '@codemirror/language';
import { Compartment, EditorState, type Extension, StateEffect, type Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { Editor } from 'obsidian';
import type { NoteStructure, Position } from './core/insertion';
import { type LineTokens, type ParseMarkdown, readStructure, type Token } from './core/note-structure';

// 1 回の挿入で解析を待つ合計の時間。届かなければ、入れる場所を決めない。
const PARSE_BUDGET_MS = 1000;

/** Obsidian の `Editor` の下にある CodeMirror 6 の `EditorView`。型には無いが、1.0 以降のエディタは `cm` に持つ。 */
export function editorView(editor: Editor): EditorView | null {
	const { cm } = editor as Editor & { cm?: unknown };
	return cm instanceof EditorView ? cm : null;
}

/** ある時点のノートの行と、その行に対する構造の事実。 */
export interface NoteSnapshot {
	/** 読んだときのエディタの state。同じ物のままなら、文書も設定（字下げの幅など）も変わっておらず、行も構造も同じ。 */
	state: EditorState;
	lines: string[];
	structure: NoteStructure;
}

/**
 * エディタの今の構文木から、ノートの行と構造の事実を読む。
 * 時間内に解析し終わらなければ null。途中までの構文木では、その先の範囲が分からない。
 */
export function readNote(view: EditorView): NoteSnapshot | null {
	const { state } = view;
	const deadline = Date.now() + PARSE_BUDGET_MS;
	const markdown = state.facet(language);
	const tokens = markdown && tokensOf(state, deadline);
	if (!markdown || !tokens) return null;
	const lines = state.doc.toJSON();
	let complete = true;
	const reparse: ParseMarkdown = (inner) => {
		// 字下げの幅はエディタの設定に揃える（タブの字下げのリストや字下げのコード）。
		const extensions = [markdown.extension, EditorState.tabSize.of(state.tabSize), indentUnit.of(state.facet(indentUnit))];
		const innerTokens = tokensOf(EditorState.create({ doc: inner.join('\n'), extensions }), deadline);
		if (!innerTokens) complete = false;
		return innerTokens ?? [];
	};
	const structure = readStructure(lines, tokens, reparse);
	return complete ? { state, lines, structure } : null;
}

function tokensOf(state: EditorState, deadline: number): LineTokens[] | null {
	const tree = ensureSyntaxTree(state, state.doc.length, Math.max(0, deadline - Date.now()));
	return tree && lineTokens(tree, state.doc);
}

function lineTokens(tree: ReturnType<typeof syntaxTree>, doc: Text): LineTokens[] {
	const tokens: Token[][] = Array.from({ length: doc.lines }, () => []);
	tree.iterate({
		enter(node) {
			if (node.type.isTop) return;
			const line = doc.lineAt(node.from);
			tokens[line.number - 1]?.push({
				classes: node.name.split('_'),
				from: node.from - line.from,
				to: Math.min(node.to, line.to) - line.from,
			});
		},
	});
	return tokens;
}

export interface PositionTracker {
	/** 開いたときの位置を、その後の編集に合わせて動かした位置。追えなくなっていれば null。 */
	position(): Position | null;
	stop(): void;
}

// どのエディタにも同じ 1 つを使い、開くたびに設定を増やさない。
const tracking = new Compartment();
// 登録した枠が届いていないエディタ（ほかのプラグインが作るエディタなど）に、その場で足す枠。
// 後から登録した枠が届いても同じ枠が 2 つにならないよう、別の物にする。そこでだけ、空の枠が残る。
const lateTracking = new Compartment();

/** 位置の追跡を入れる空の枠。main.ts が `registerEditorExtension` で全部のエディタに入れ、プラグインを止めると Obsidian が外す。 */
export const positionTracking: Extension = tracking.of([]);

/** モーダルを開いている間のノートの編集を追い、開いたときのカーソルの位置を写し続ける。 */
export function trackPosition(view: EditorView, { line, ch }: Position): PositionTracker {
	let offset = view.state.doc.line(line + 1).from + ch;
	let seen = view.state.doc;
	const listener = EditorView.updateListener.of((update) => {
		if (update.docChanged) offset = update.changes.mapPos(offset);
		seen = update.state.doc;
	});
	const slot = tracking.get(view.state) === undefined ? lateTracking : tracking;
	view.dispatch({
		effects: slot.get(view.state) === undefined
			? StateEffect.appendConfig.of(slot.of(listener))
			: slot.reconfigure(listener),
	});
	return {
		position() {
			// エディタの state ごと差し替えられると、変更が届かない。そのときは写せないと返す。
			if (view.state.doc !== seen) return null;
			const at = seen.lineAt(offset);
			return { line: at.number - 1, ch: offset - at.from };
		},
		stop() {
			// 後から開いた物が同じ所に自分のリスナーを入れていれば、それは外さない。
			if (slot.get(view.state) === listener) view.dispatch({ effects: slot.reconfigure([]) });
		},
	};
}
