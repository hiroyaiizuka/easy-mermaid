import { describe, expect, it } from 'vitest';
import { blockInsertion } from '../src/core/insertion';

const BLOCK = '```mermaid\nflowchart TB\n```';

describe('blockInsertion', () => {
	it('inserts the block as is on an empty line', () => {
		expect(blockInsertion('', 0, BLOCK)).toBe(BLOCK);
	});

	it('starts a new paragraph when text comes before the cursor', () => {
		expect(blockInsertion('Hello', 5, BLOCK)).toBe(`\n\n${BLOCK}`);
	});

	it('ends the paragraph when text comes after the cursor', () => {
		expect(blockInsertion('Hello', 0, BLOCK)).toBe(`${BLOCK}\n\n`);
	});

	it('splits the line when the cursor is in the middle', () => {
		expect(blockInsertion('Hello world', 5, BLOCK)).toBe(`\n\n${BLOCK}\n\n`);
	});
});
