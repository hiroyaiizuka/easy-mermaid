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
