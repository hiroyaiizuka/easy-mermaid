import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings, partsFolderOf } from '../src/settings';

describe('DEFAULT_SETTINGS', () => {
	it('has a value for every setting', () => {
		expect(DEFAULT_SETTINGS).toEqual({ defaultDirection: 'TB', partsFolder: 'Mermaid' });
	});
});

describe('parseSettings', () => {
	it('fills in defaults when nothing is stored', () => {
		expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
	});

	it('keeps a stored direction the flowchart offers', () => {
		expect(parseSettings({ defaultDirection: 'RL' })).toMatchObject({ defaultDirection: 'RL' });
	});

	it('falls back when the stored direction is not one the flowchart offers', () => {
		expect(parseSettings({ defaultDirection: 'XX' })).toMatchObject({ defaultDirection: 'TB' });
		expect(parseSettings({ defaultDirection: 3 })).toMatchObject({ defaultDirection: 'TB' });
	});
});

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

	it('is applied when settings are read', () => {
		expect(parseSettings({ partsFolder: '/Parts/' })).toMatchObject({ partsFolder: 'Parts' });
		expect(parseSettings({ partsFolder: '' })).toMatchObject({ partsFolder: 'Mermaid' });
	});
});
