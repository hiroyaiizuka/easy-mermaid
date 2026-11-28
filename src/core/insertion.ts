/** カーソルのある行に挿入する文字列。行の途中なら空行で挟み、ブロックを独立した段落にする。 */
export function blockInsertion(line: string, ch: number, block: string): string {
	const before = line.slice(0, ch) ? '\n\n' : '';
	const after = line.slice(ch) ? '\n\n' : '';
	return `${before}${block}${after}`;
}
