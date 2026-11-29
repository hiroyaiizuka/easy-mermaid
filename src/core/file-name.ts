/** 新しく作るファイルの名前（拡張子と番号の前）の UTF-8 のバイト数の上限。部品ノートの名前と同じく、ファイル名の上限 255 バイトに余裕を残す。 */
export const MAX_FILE_NAME_BYTES = 200;

/**
 * `existing`（同じフォルダのファイル名）に無い `<base><extension>`。あれば ` 2` から番号を付ける。大文字と小文字は区別しない。
 * 名前が長いときは、拡張子を足してもファイル名に収まるよう、文字の切れ目で縮める。
 * Canvas（`.canvas`）と Excalidraw の図面（`.excalidraw.md`）を、ノートの隣に作るときに使う。
 */
export function freeFileName(base: string, extension: string, existing: readonly string[]): string {
	const name = cutToBytes(base, MAX_FILE_NAME_BYTES);
	const taken = new Set(existing.map((file) => file.normalize('NFC').toLowerCase()));
	const isFree = (candidate: string) => !taken.has(`${candidate}${extension}`.normalize('NFC').toLowerCase());
	if (isFree(name)) return `${name}${extension}`;
	for (let n = 2; ; n++) {
		if (isFree(`${name} ${n}`)) return `${name} ${n}${extension}`;
	}
}

function cutToBytes(text: string, limit: number): string {
	const encoder = new TextEncoder();
	let cut = '';
	let size = 0;
	for (const char of text) {
		size += encoder.encode(char).length;
		if (size > limit) break;
		cut += char;
	}
	return cut;
}
