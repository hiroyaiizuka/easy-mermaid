import type { TreeDefinition } from '../diagram';
import { quotedShape } from './pattern';

// id を書かないとラベルが id になり、同じラベルの話題がぶつかるので、どの形も `n1` を付けて書く。
// 引用符で囲めば、ラベルの括弧が形の記法と食い違わない（Pele と上流の Mermaid の字句解析の NSTR）。
export const MINDMAP: TreeDefinition = {
	structure: 'tree',
	id: 'mindmap',
	name: 'Mind map',
	terms: { node: 'topic', nodes: 'Topics' },
	header: () => ['mindmap'],
	shapes: [
		// 形の無い既定の見た目を id 付きで書けるのは `(-` と `-)` だけ（両方の getType がどの形にも当てない）。
		quotedShape('default', 'Default', '(-', '-)'),
		quotedShape('square', 'Square', '[', ']'),
		quotedShape('rounded', 'Rounded', '(', ')'),
		quotedShape('circle', 'Circle', '((', '))'),
		quotedShape('bang', 'Bang', '))', '(('),
		quotedShape('cloud', 'Cloud', ')', '('),
		quotedShape('hexagon', 'Hexagon', '{{', '}}'),
	],
	sample: () => ({
		nodes: [
			{ id: 'n1', label: 'Topic', shape: 'default' },
			{ id: 'n2', label: 'Idea 1', shape: 'default', parent: 'n1' },
			{ id: 'n3', label: 'Detail', shape: 'default', parent: 'n2' },
			{ id: 'n4', label: 'Idea 2', shape: 'default', parent: 'n1' },
		],
		links: [],
	}),
};
