import { describe, expect, it } from 'vitest';
import {
	DEFAULT_EXCALIDRAW_PLACEMENT, drawingTitle, isDrawingName, EMBED_SIZE, embedSize, IMAGE_NOTICE, missingExcalidrawMessage,
	placedNotices, placementOrder, placementOrigin, shiftTo, WIDE_EMBED_SIZE,
} from '../src/core/excalidraw';
import { COPY_NOTICE } from '../src/core/notices';

describe('placementOrder', () => {
	it('puts the default first (shapes until the owner decides)', () => {
		expect(DEFAULT_EXCALIDRAW_PLACEMENT).toBe('shapes');
		expect(placementOrder()).toEqual(['shapes', 'embed']);
		expect(placementOrder('embed')).toEqual(['embed', 'shapes']);
	});
});

describe('placementOrigin', () => {
	it('starts at the origin on an empty drawing', () => {
		expect(placementOrigin(null)).toEqual({ x: 0, y: 0 });
	});

	it('goes 40 to the right of everything there, with the top edges lined up', () => {
		expect(placementOrigin({ x: -100, y: -30, width: 300, height: 500 })).toEqual({ x: 240, y: -30 });
	});
});

describe('shiftTo', () => {
	it('moves the converted shapes so their top-left corner lands on the origin', () => {
		expect(shiftTo({ x: 12, y: -8, width: 200, height: 100 }, { x: 240, y: 0 })).toEqual({ dx: 228, dy: 8 });
		expect(shiftTo({ x: 0, y: 0, width: 1, height: 1 }, { x: 0, y: 0 })).toEqual({ dx: 0, dy: 0 });
	});
});

describe('isDrawingName', () => {
	it('tells drawings from part notes', () => {
		expect(isDrawingName('Flow.excalidraw.md')).toBe(true);
		expect(isDrawingName('Flow.Excalidraw.MD')).toBe(true);
		expect(isDrawingName('Flow.md')).toBe(false);
		expect(isDrawingName('excalidraw.md')).toBe(false);
	});
});

describe('drawingTitle', () => {
	it('drops the drawing extensions', () => {
		expect(drawingTitle('Board.excalidraw.md')).toBe('Board');
		expect(drawingTitle('Old.excalidraw')).toBe('Old');
		expect(drawingTitle('Sketch.md')).toBe('Sketch');
	});
});

describe('embedSize', () => {
	it('starts at 460×480 for most diagrams', () => {
		expect(embedSize('flowchart TB\n    n1["Start"]')).toEqual(EMBED_SIZE);
		expect(embedSize('sequenceDiagram\n    participant n1 as Alice')).toEqual(EMBED_SIZE);
		expect(embedSize('mindmap\n    n1("Topic")')).toEqual(EMBED_SIZE);
		expect(embedSize('')).toEqual(EMBED_SIZE);
	});

	it('is wide for left-to-right flowcharts, gantt and timeline', () => {
		expect(embedSize('flowchart LR\n    A --> B')).toEqual(WIDE_EMBED_SIZE);
		expect(embedSize('graph RL;A-->B')).toEqual(WIDE_EMBED_SIZE);
		expect(embedSize('gantt\n    title Plan')).toEqual(WIDE_EMBED_SIZE);
		expect(embedSize('timeline\n    2026 : Start')).toEqual(WIDE_EMBED_SIZE);
	});

	it('reads the header after frontmatter, comments and blank lines', () => {
		expect(embedSize('\n---\ntitle: Flow\n---\n%% a comment\n  flowchart LR\n  A --> B')).toEqual(WIDE_EMBED_SIZE);
		expect(embedSize('%% flowchart LR\nflowchart TB')).toEqual(EMBED_SIZE);
	});

	it('hands out a fresh object each time', () => {
		const size = embedSize('flowchart TB');
		size.width = 1;
		expect(embedSize('flowchart TB')).toEqual(EMBED_SIZE);
	});
});

describe('missingExcalidrawMessage', () => {
	it('is null when Excalidraw, its automation API and Extras are all there', () => {
		expect(missingExcalidrawMessage({ automate: true, excalidraw: true, extras: true })).toBeNull();
	});

	it.each([
		[{ automate: false, excalidraw: false, extras: false }, 'Install and enable Excalidraw and Excalidraw Extras'],
		[{ automate: true, excalidraw: true, extras: false }, 'Install and enable Excalidraw Extras to'],
		[{ automate: false, excalidraw: false, extras: true }, 'Install and enable Excalidraw to'],
		[{ automate: true, excalidraw: false, extras: true }, 'Install and enable Excalidraw to'],
	])('names what is missing for %o', (presence, start) => {
		const message = missingExcalidrawMessage(presence);
		expect(message).toContain(start);
		expect(message).toContain('Nothing was changed.');
	});
});

describe('missingExcalidrawMessage for another version of Excalidraw', () => {
	it.each([true, false])('asks for an update when the plugin is on but its API lacks a call we use (Extras: %s)', (extras) => {
		const message = missingExcalidrawMessage({ automate: false, excalidraw: true, extras });
		expect(message).toContain('Update Excalidraw');
		expect(message).toContain('Nothing was changed.');
	});
});

describe('placedNotices', () => {
	it('says where the part went, and that shapes are a copy', () => {
		expect(placedNotices('Host.excalidraw.md', 'shapes', ['rectangle', 'diamond', 'arrow', 'text'])).toEqual(['Added to Host.excalidraw.md.', COPY_NOTICE]);
		expect(COPY_NOTICE).toBe('This is a copy. Editing the part will not update it.');
	});

	it('says the diagram became an image when the shapes came out as one image', () => {
		expect(placedNotices('A.excalidraw.md', 'shapes', ['image'])).toEqual(['Added to A.excalidraw.md.', IMAGE_NOTICE]);
		expect(IMAGE_NOTICE).toContain('Embed');
	});

	it('adds nothing more for an embed, which stays in sync', () => {
		expect(placedNotices('A.excalidraw.md', 'embed', ['embeddable'])).toEqual(['Added to A.excalidraw.md.']);
	});

	it('keeps the copy notice for a single shape that is not an image', () => {
		expect(placedNotices('A.excalidraw.md', 'shapes', ['rectangle'])).toEqual(['Added to A.excalidraw.md.', COPY_NOTICE]);
	});
});
