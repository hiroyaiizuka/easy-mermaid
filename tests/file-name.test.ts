import { describe, expect, it } from 'vitest';
import { freeFileName, MAX_FILE_NAME_BYTES } from '../src/core/file-name';

describe('freeFileName', () => {
	it('uses the note name when no file has it', () => {
		expect(freeFileName('Host', '.canvas', ['Host.md'])).toBe('Host.canvas');
		expect(freeFileName('Host', '.excalidraw.md', ['Host.md', 'Host.canvas'])).toBe('Host.excalidraw.md');
	});

	it('numbers the name when it is taken, ignoring case', () => {
		expect(freeFileName('Host', '.canvas', ['Host.md', 'host.canvas'])).toBe('Host 2.canvas');
		expect(freeFileName('Host', '.canvas', ['Host.canvas', 'Host 2.canvas', 'HOST 3.CANVAS'])).toBe('Host 4.canvas');
		expect(freeFileName('Host', '.excalidraw.md', ['host.excalidraw.md', 'Host 2.Excalidraw.md'])).toBe('Host 3.excalidraw.md');
	});

	it('shortens a long note name at a character boundary so the file name fits', () => {
		const name = freeFileName('あ'.repeat(84), '.canvas', []);
		expect(name).toBe(`${'あ'.repeat(66)}.canvas`);
		expect(new TextEncoder().encode(name.replace(/\.canvas$/, '')).length).toBeLessThanOrEqual(MAX_FILE_NAME_BYTES);
	});
});
