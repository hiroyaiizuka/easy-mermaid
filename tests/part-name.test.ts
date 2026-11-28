import { describe, expect, it } from 'vitest';
import { defaultPartName, findTakenName, MAX_PART_NAME_LENGTH, numberedPartName, toPartName } from '../src/core/part-name';

describe('toPartName', () => {
	it('keeps an ordinary name', () => {
		expect(toPartName('Login flow')).toBe('Login flow');
	});

	it('replaces characters no OS allows in a file name', () => {
		expect(toPartName('a\\b/c:d*e?f"g<h>i|j')).toBe('a-b-c-d-e-f-g-h-i-j');
	});

	it('replaces characters that break a link', () => {
		expect(toPartName('a#b^c[d]e')).toBe('a-b-c-d-e');
	});

	it('drops control characters and collapses whitespace', () => {
		expect(toPartName('  a\tb\n\nc\u0007d  ')).toBe('a b cd');
	});

	it('drops leading dots and trailing dots and spaces', () => {
		expect(toPartName('..hidden')).toBe('hidden');
		expect(toPartName('name. . ')).toBe('name');
	});

	it('avoids Windows reserved names, with or without an extension, in any case', () => {
		expect(toPartName('CON')).toBe('CON_');
		expect(toPartName('nul')).toBe('nul_');
		expect(toPartName('com1')).toBe('com1_');
		expect(toPartName('LPT9.txt')).toBe('LPT9_.txt');
		expect(toPartName('CONSOLE')).toBe('CONSOLE');
	});

	it('normalizes to NFC', () => {
		expect(toPartName('Café')).toBe('Café');
	});

	it('cuts long names without splitting a character or leaving a trailing space', () => {
		const name = toPartName(`${'a'.repeat(MAX_PART_NAME_LENGTH - 1)} b`);
		expect(name).toBe('a'.repeat(MAX_PART_NAME_LENGTH - 1));
		const emoji = toPartName('😀'.repeat(MAX_PART_NAME_LENGTH + 5));
		expect(emoji).toBe('😀'.repeat(MAX_PART_NAME_LENGTH));
	});

	it('returns null when nothing usable is left', () => {
		expect(toPartName('')).toBeNull();
		expect(toPartName('   ')).toBeNull();
		expect(toPartName('...')).toBeNull();
	});
});

describe('numberedPartName', () => {
	it('picks the first free number for an empty name', () => {
		expect(numberedPartName([])).toBe('Mermaid part 1');
		expect(numberedPartName(['mermaid PART 1.md', 'Mermaid part 2.md'])).toBe('Mermaid part 3');
	});
});

describe('findTakenName', () => {
	it('finds an existing note with the same name, ignoring case', () => {
		expect(findTakenName('flow', ['Other.md', 'FLOW.md'])).toBe('FLOW.md');
		expect(findTakenName('flow', ['flow.canvas', 'flows.md'])).toBeNull();
	});

	it('compares NFC with NFD names', () => {
		expect(findTakenName('Café', ['Café.md'])).toBe('Café.md');
	});
});

describe('defaultPartName', () => {
	it('uses the label of the first node', () => {
		expect(defaultPartName('flowchart TB\n    n1["Start"]\n    n2["Done"]')).toBe('Start');
		expect(defaultPartName('graph LR\n  A[Begin here] --> B(End)')).toBe('Begin here');
		expect(defaultPartName('flowchart LR\n  A((Circle))')).toBe('Circle');
		expect(defaultPartName('flowchart LR\n  A{Choose?}')).toBe('Choose-');
	});

	it('falls back when no node has a label', () => {
		expect(defaultPartName('flowchart LR\n  A --> B')).toBe('Mermaid part');
		expect(defaultPartName('sequenceDiagram\n  Alice->>Bob: Hi')).toBe('Mermaid part');
		expect(defaultPartName('')).toBe('Mermaid part');
	});
});
