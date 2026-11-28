import type { NodeShape, TreeDefinition } from '../diagram';
import { quoteLabel } from '../label';

// id を書かないとラベルが id になり、同じラベルの話題がぶつかるので、どの形も `n1` を付けて書く。
// 引用符で囲めば、ラベルの括弧が形の記法と食い違わない（Pele と上流の Mermaid の字句解析の NSTR）。
function shape(id: string, name: string, open: string, close: string): NodeShape {
	return { id, name, line: (node, label) => `${node}${open}${quoteLabel(label || ' ')}${close}` };
}

export const MINDMAP: TreeDefinition = {
	structure: 'tree',
	id: 'mindmap',
	name: 'Mind map',
	terms: { node: 'topic', nodes: 'Topics' },
	header: () => ['mindmap'],
	shapes: [
		// 形の無い既定の見た目を id 付きで書けるのは `(-` と `-)` だけ（両方の getType がどの形にも当てない）。
		shape('default', 'Default', '(-', '-)'),
		shape('square', 'Square', '[', ']'),
		shape('rounded', 'Rounded', '(', ')'),
		shape('circle', 'Circle', '((', '))'),
		shape('bang', 'Bang', '))', '(('),
		shape('cloud', 'Cloud', ')', '('),
		shape('hexagon', 'Hexagon', '{{', '}}'),
	],
};
