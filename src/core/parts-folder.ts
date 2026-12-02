/** 設定「Parts folder」が空か使えない値のときのフォルダ。 */
export const DEFAULT_PARTS_FOLDER = 'Mermaid';

/**
 * 部品ノートのフォルダ。前後の `/` と空白を落とし、空なら既定に戻す。
 * 設定タブは入力をそのまま settings に書くので、使うたびにもこれを通す。
 */
export function partsFolderOf(value: unknown): string {
	return readPartsFolder(value).folder;
}

/** partsFolderOf と、設定の値を使えたか（使えずに既定に戻したら `default`）。 */
export function readPartsFolder(value: unknown): { folder: string; source: 'settings' | 'default' } {
	const fallback = { folder: DEFAULT_PARTS_FOLDER, source: 'default' } as const;
	if (typeof value !== 'string') return fallback;
	// Obsidian の normalizePath と同じく、`\` と続いた `/` を 1 つの `/` にし、NFC にそろえる。
	const segments = value.normalize('NFC').split(/[\\/]+/).map((segment) => segment.trim()).filter((segment) => segment && segment !== '.');
	// `..` は Vault の外を指しうる。`.` で始まるフォルダ（`.obsidian` など）は Obsidian が読み込まない。どちらも既定に戻す。
	if (segments.length === 0 || segments.some((segment) => segment.startsWith('.'))) return fallback;
	return { folder: segments.join('/'), source: 'settings' };
}

/**
 * 設定のフォルダを、Vault にあるフォルダの綴りに合わせる（大文字と小文字を区別せずに探す）。
 * macOS や Windows では `mermaid` と `Mermaid` は同じフォルダなので、綴りが違っても同じ物を指す。
 * `subfolders` は Vault の中のパス（根は空文字）の直下のフォルダの名前。
 */
export function resolveFolder(folder: string, subfolders: (path: string) => readonly string[]): string {
	const resolved: string[] = [];
	const segments = folder.split('/');
	for (const [i, segment] of segments.entries()) {
		const wanted = segment.toLowerCase();
		const names = subfolders(resolved.join('/'));
		// 大文字と小文字を区別するファイルシステムで両方あるときは、綴りがぴったり合う方を使う。
		// 設定は NFC にそろえてあるが、ディスクの名前は NFD のこともある（macOS の古い Vault や同期ツール）。
		const next = names.find((name) => name.normalize('NFC') === segment)
			?? names.find((name) => name.normalize('NFC').toLowerCase() === wanted);
		if (next === undefined) return [...resolved, ...segments.slice(i)].join('/');
		resolved.push(next);
	}
	return resolved.join('/');
}
