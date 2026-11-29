import { App, TFile, WorkspaceLeaf } from 'obsidian';

/** タブが開いているファイル。後回しで読み込まれていないタブも、保存された状態から読む。 */
export function fileOfLeaf(app: App, leaf: WorkspaceLeaf): TFile | null {
	const path: unknown = leaf.getViewState().state?.file;
	return typeof path === 'string' ? app.vault.getFileByPath(path) : null;
}
