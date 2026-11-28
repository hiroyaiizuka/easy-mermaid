import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings } from '../src/settings';

describe('DEFAULT_SETTINGS', () => {
	it('has a value for every setting', () => {
		expect(DEFAULT_SETTINGS).toEqual({ defaultDirection: 'TB' });
	});
});

describe('parseSettings', () => {
	it('fills in defaults when nothing is stored', () => {
		expect(parseSettings(null)).toEqual({ defaultDirection: 'TB' });
	});

	it('keeps a stored direction the flowchart offers', () => {
		expect(parseSettings({ defaultDirection: 'RL' })).toEqual({ defaultDirection: 'RL' });
	});

	it('falls back when the stored direction is not one the flowchart offers', () => {
		expect(parseSettings({ defaultDirection: 'XX' })).toEqual({ defaultDirection: 'TB' });
		expect(parseSettings({ defaultDirection: 3 })).toEqual({ defaultDirection: 'TB' });
	});
});
