import { describe, expect, it } from 'vitest';
import { partsFolderOf, readPartsFolder, resolveFolder } from '../src/core/parts-folder';

describe('partsFolderOf', () => {
	it('keeps a folder path', () => {
		expect(partsFolderOf('Diagrams/Parts')).toBe('Diagrams/Parts');
	});

	it('drops slashes and whitespace around the path', () => {
		expect(partsFolderOf('  /Diagrams/Parts/ ')).toBe('Diagrams/Parts');
	});

	it('normalizes separators the way Obsidian writes vault paths', () => {
		expect(partsFolderOf('Diagrams//Parts')).toBe('Diagrams/Parts');
		expect(partsFolderOf('Diagrams\\Parts')).toBe('Diagrams/Parts');
		expect(partsFolderOf('Diagrams / Parts')).toBe('Diagrams/Parts');
		expect(partsFolderOf('./Parts/.')).toBe('Parts');
		expect(partsFolderOf('Cafe\u0301')).toBe('Caf\u00e9');
	});

	it('refuses a path that climbs out of the vault', () => {
		expect(partsFolderOf('../Shared')).toBe('Mermaid');
		expect(partsFolderOf('Parts/../../x')).toBe('Mermaid');
	});

	it('refuses hidden folders, which Obsidian does not index', () => {
		expect(partsFolderOf('.config')).toBe('Mermaid');
		expect(partsFolderOf('Notes/.parts')).toBe('Mermaid');
	});

	it('falls back to the default for an empty or missing value', () => {
		expect(partsFolderOf(' / ')).toBe('Mermaid');
		expect(partsFolderOf(undefined)).toBe('Mermaid');
		expect(partsFolderOf(3)).toBe('Mermaid');
	});
});

describe('readPartsFolder', () => {
	it('says the setting was used only when partsFolderOf kept it', () => {
		expect(readPartsFolder('Diagrams')).toEqual({ folder: 'Diagrams', source: 'settings' });
		expect(readPartsFolder('Mermaid')).toEqual({ folder: 'Mermaid', source: 'settings' });
		expect(readPartsFolder('')).toEqual({ folder: 'Mermaid', source: 'default' });
		expect(readPartsFolder('../x')).toEqual({ folder: 'Mermaid', source: 'default' });
		expect(readPartsFolder(undefined)).toEqual({ folder: 'Mermaid', source: 'default' });
	});
});

describe('resolveFolder', () => {
	/** Vault のフォルダの木（`/` 区切りのパス → 直下のフォルダの名前）。 */
	const tree = (folders: Record<string, string[]>) => (path: string) => folders[path] ?? [];

	it('keeps the setting when the folder is not there yet', () => {
		expect(resolveFolder('Mermaid', tree({ '': ['Notes'] }))).toBe('Mermaid');
		expect(resolveFolder('Diagrams/Parts', tree({ '': ['Diagrams'] }))).toBe('Diagrams/Parts');
	});

	it('takes the spelling on disk when only the case differs', () => {
		expect(resolveFolder('Mermaid', tree({ '': ['mermaid'] }))).toBe('mermaid');
		expect(resolveFolder('Diagrams/Parts', tree({ '': ['diagrams'], 'diagrams': ['PARTS'] }))).toBe('diagrams/PARTS');
	});

	it('prefers the exact spelling when both spellings are on disk', () => {
		expect(resolveFolder('Mermaid', tree({ '': ['mermaid', 'Mermaid'] }))).toBe('Mermaid');
	});

	it('matches a folder whose name is stored decomposed (NFD) on disk', () => {
		expect(resolveFolder('Caf\u00e9', tree({ '': ['Cafe\u0301'] }))).toBe('Cafe\u0301');
	});
});
