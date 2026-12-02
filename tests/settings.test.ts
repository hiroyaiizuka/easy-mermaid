import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings } from '../src/settings';

describe('DEFAULT_SETTINGS', () => {
	it('has a value for every setting', () => {
		expect(DEFAULT_SETTINGS).toEqual({ defaultDirection: 'TB', partsFolder: 'Mermaid', useClaudeCode: false, claudeCodePath: '' });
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

describe('partsFolder in the settings', () => {
	it('is applied when settings are read', () => {
		expect(parseSettings({ partsFolder: '/Parts/' })).toMatchObject({ partsFolder: 'Parts' });
		expect(parseSettings({ partsFolder: '' })).toMatchObject({ partsFolder: 'Mermaid' });
	});
});

describe('Claude Code in the settings', () => {
	it('is off unless it was turned on with true', () => {
		expect(parseSettings({ useClaudeCode: true })).toMatchObject({ useClaudeCode: true });
		expect(parseSettings({ useClaudeCode: 'true' })).toMatchObject({ useClaudeCode: false });
		expect(parseSettings({})).toMatchObject({ useClaudeCode: false });
	});

	it('keeps a stored path, and is empty (find it automatically) otherwise', () => {
		expect(parseSettings({ claudeCodePath: '/opt/homebrew/bin/claude' })).toMatchObject({ claudeCodePath: '/opt/homebrew/bin/claude' });
		expect(parseSettings({ claudeCodePath: 3 })).toMatchObject({ claudeCodePath: '' });
	});
});
