import { ensureSyntaxTree, language, type Language, syntaxTree } from '@codemirror/language';
import { Compartment, EditorState, StateEffect, type Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { Editor } from 'obsidian';
import type { NoteStructure, Position } from './core/insertion';
import { type LineTokens, type ParseMarkdown, readStructure, type Token } from './core/note-structure';

// 挿入の 1 回だけ待つ。届かなければ、そこまでの解析で決める。
const PARSE_TIMEOUT_MS = 1000;

const NO_STRUCTURE: NoteStructure = { regions: [], containers: [] };

/** Obsidian の `Editor` の下にある CodeMirror 6 の `EditorView`。型には無いが、1.0 以降のエディタは `cm` に持つ。 */
export function editorView(editor: Editor): EditorView | null {
	const { cm } = editor as Editor & { cm?: unknown };
	return cm instanceof EditorView ? cm : null;
}

/** エディタの今の構文木から、ノートの構造の事実を読む。`EditorView` が無ければ、構造の無いノートとして扱う。 */
export function readNoteStructure(view: EditorView | null): NoteStructure {
	if (!view) return NO_STRUCTURE;
	const { state } = view;
	return readStructure(state.doc.toJSON(), tokensOf(state), reparse(state.facet(language)));
}

function tokensOf(state: EditorState): LineTokens[] {
	const tree = ensureSyntaxTree(state, state.doc.length, PARSE_TIMEOUT_MS) ?? syntaxTree(state);
	return lineTokens(tree, state.doc);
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

/** 引用の中身を、ノートと同じ言語だけを入れた別の state で解析する。ノートとエディタには触れない。 */
function reparse(markdown: Language | null): ParseMarkdown {
	return (lines) => (markdown ? tokensOf(EditorState.create({ doc: lines.join('\n'), extensions: markdown.extension })) : []);
}

export interface PositionTracker {
	/** 開いたときの位置を、その後の編集に合わせて動かした位置。追えなくなっていれば null。 */
	position(): Position | null;
	stop(): void;
}

// どのエディタにも同じ 1 つを使い、開くたびに設定を増やさない。
const tracking = new Compartment();

/** モーダルを開いている間のノートの編集を追い、開いたときのカーソルの位置を写し続ける。 */
export function trackPosition(view: EditorView, { line, ch }: Position): PositionTracker {
	let offset = view.state.doc.line(line + 1).from + ch;
	let seen = view.state.doc;
	const listener = EditorView.updateListener.of((update) => {
		if (update.docChanged) offset = update.changes.mapPos(offset);
		seen = update.state.doc;
	});
	view.dispatch({
		effects: tracking.get(view.state) === undefined
			? StateEffect.appendConfig.of(tracking.of(listener))
			: tracking.reconfigure(listener),
	});
	return {
		position() {
			// エディタの state ごと差し替えられると、変更が届かない。そのときは写せないと返す。
			if (view.state.doc !== seen) return null;
			const at = seen.lineAt(offset);
			return { line: at.number - 1, ch: offset - at.from };
		},
		stop() {
			if (tracking.get(view.state) !== undefined) view.dispatch({ effects: tracking.reconfigure([]) });
		},
	};
}
