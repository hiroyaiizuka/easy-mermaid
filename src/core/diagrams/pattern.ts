import type { NodeShape } from '../diagram';
import { quoteLabel, unescapeText } from '../label';

// 定義の読み取り（NodeShape.parse・LinkStyle.parse）が組む正規表現の部品。
// id の形が自分の振り方（`n1`・`[*]`）かと、生成し直して同じ行になるかは、読み取り（parse.ts）が確かめる。

/** 記法の記号（`-->`・`((` など）を、正規表現の中で文字のまま合わせる形にする。 */
export function literal(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&');
}

/** ノードの行の id。形の記号を取り込まないよう、英数字だけ。 */
export const NODE_TOKEN = '(\\w+)';

/** 辺の端（ノードの id か `[*]`）。辺の行は端を空白で区切って書く。 */
export const END = '(\\S+)';

/** quoteLabel が書いた `"…"`（中に `"` は来ない）。捕まえるのは引用符の中。 */
export const QUOTED = '"([^"]*)"';

/** `^…$` で囲んだ正規表現を作り、合えば捕まえた物を返す。 */
export function matcher(pattern: string): (line: string) => (string | undefined)[] | null {
	const regex = new RegExp(`^${pattern}$`);
	return (line) => {
		const match = line.match(regex);
		return match ? match.slice(1) : null;
	};
}

/**
 * `n1["…"]` のように、id の後ろに引用符で囲んだラベルを形の記号で挟む形（フローチャートとマインドマップ）。
 * 引用符で囲めば、ラベルの括弧が形の記法と食い違わない。空のラベルは空白 1 つにして、形だけの箱を残す。
 */
export function quotedShape(id: string, name: string, open: string, close: string): NodeShape {
	const read = matcher(`${NODE_TOKEN}${literal(open)}${QUOTED}${literal(close)}`);
	return {
		id,
		name,
		line: (node, label) => `${node}${open}${quoteLabel(label || ' ')}${close}`,
		parse: (line) => {
			const [node, quoted] = read(line) ?? [];
			if (node === undefined || quoted === undefined) return null;
			const label = unescapeText(quoted);
			return { id: node, label: label === ' ' ? '' : label };
		},
	};
}
