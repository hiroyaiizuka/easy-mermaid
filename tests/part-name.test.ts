import { describe, expect, it } from 'vitest';
import { defaultPartName, findTakenName, freePartName, MAX_PART_NAME_BYTES, numberedPartName, toPartName } from '../src/core/part-name';

const bytes = (text: string) => new TextEncoder().encode(text).length;

describe('toPartName', () => {
	it('keeps an ordinary name', () => {
		expect(toPartName('Login flow')).toBe('Login flow');
	});

	it('replaces characters no OS allows in a file name', () => {
		expect(toPartName('a\\b/c:d*e?f"g<h>i|j')).toBe('a-b-c-d-e-f-g-h-i-j');
	});

	it('replaces characters that break a link', () => {
		expect(toPartName('a#b^c[d]e')).toBe('a-b-c-d-e');
		expect(toPartName('a%%b'), '%% would open an Obsidian comment').toBe('a-b');
		expect(toPartName('100%')).toBe('100%');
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
		expect(toPartName('CON  .'), 'trailing dots and spaces are dropped first').toBe('CON_');
		const long = toPartName(`con.${'a'.repeat(300)}`) ?? '';
		expect(long.startsWith('con_.')).toBe(true);
		expect(bytes(long), 'the rewrite stays within the limit').toBeLessThanOrEqual(MAX_PART_NAME_BYTES);
	});

	it('normalizes to NFC', () => {
		expect(toPartName('Café')).toBe('Café');
	});

	it('cuts long names to the byte limit without splitting a character or leaving a trailing space', () => {
		expect(toPartName(`${'a'.repeat(MAX_PART_NAME_BYTES - 1)} b`)).toBe('a'.repeat(MAX_PART_NAME_BYTES - 1));
		// 'あ' is 3 bytes and '😀' is 4 bytes in UTF-8, the unit file systems limit names in.
		expect(toPartName('あ'.repeat(200))).toBe('あ'.repeat(Math.floor(MAX_PART_NAME_BYTES / 3)));
		expect(toPartName('😀'.repeat(100))).toBe('😀'.repeat(Math.floor(MAX_PART_NAME_BYTES / 4)));
		expect(bytes(`${toPartName('あ'.repeat(200))}.md`)).toBeLessThanOrEqual(255);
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

describe('freePartName', () => {
	it('keeps a free name and numbers a taken one', () => {
		expect(freePartName('Start', ['Other.md'])).toBe('Start');
		expect(freePartName('Start', ['start.md', 'Start 2.md'])).toBe('Start 3');
	});

	it('makes room for the number in a name already at the byte limit', () => {
		const long = toPartName(`${'あ'.repeat(66)}ab`) ?? '';
		const numbered = freePartName(long, [`${long}.md`]);
		expect(numbered.endsWith(' 2')).toBe(true);
		expect(toPartName(numbered), 'the suggestion survives the name check unchanged').toBe(numbered);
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
	it('uses the label of the first node of a flowchart', () => {
		expect(defaultPartName('flowchart TB\n    n1["Start"]\n    n2["Done"]')).toBe('Start');
		expect(defaultPartName('graph LR\n  A[Begin here] --> B(End)')).toBe('Begin here');
		expect(defaultPartName('flowchart LR\n  A((Circle))')).toBe('Circle');
		expect(defaultPartName('flowchart LR\n  A{Choose?}')).toBe('Choose-');
		expect(defaultPartName('flowchart LR\n  A-->B[Label]')).toBe('Label');
		expect(defaultPartName('flowchart LR\n  A --> B[Label]')).toBe('Label');
		expect(defaultPartName('flowchart LR\n  A["Say (hi)"]')).toBe('Say (hi)');
		expect(defaultPartName('graph LR; A[Hello] --> B[World]'), 'a one-line flowchart').toBe('Hello');
	});

	it('skips subgraph titles', () => {
		expect(defaultPartName('flowchart TB\n  subgraph S1[Group]\n    A[Inner]\n  end')).toBe('Inner');
	});

	it('looks past Mermaid frontmatter, directives, and comments', () => {
		expect(defaultPartName('---\ntitle: x\n---\nflowchart TD\n  A[Start]')).toBe('Start');
		expect(defaultPartName('%%{init: {"theme": "dark"}}%%\nflowchart TD\n  A[Start]')).toBe('Start');
		expect(defaultPartName('flowchart TD\n  %% A[Old]\n  B[New]')).toBe('New');
	});

	it('uses the name of the first participant or actor of a sequence diagram', () => {
		expect(defaultPartName('sequenceDiagram\n    participant n1 as Browser\n    actor n2 as User\n    n1 ->> n2: Hi')).toBe('Browser');
		expect(defaultPartName('sequenceDiagram\n  actor Alice\n  participant Bob')).toBe('Alice');
		expect(defaultPartName('sequenceDiagram\n    participant n1 as #32;\n    participant n2 as Server'), 'a blank name').toBe('Server');
		expect(defaultPartName('sequenceDiagram\n    participant n1 as R#38;D#58; web<br>team'), 'escaped characters').toBe('R&D- web team');
		expect(defaultPartName('sequenceDiagram\n    participant n1 as #55357;x'), 'half of a surrogate pair').toBe('-55357;x');
	});

	it('uses the label of the first named state of a state diagram', () => {
		expect(defaultPartName('stateDiagram-v2\n    direction LR\n    state "Waiting" as n1\n    state "Done" as n2\n    [*] --> n1')).toBe('Waiting');
		expect(defaultPartName('stateDiagram\n  state n1 <<choice>>\n  state "Paid" as n2')).toBe('Paid');
	});

	it('uses the label of the root of a mind map the GUI made', () => {
		expect(defaultPartName('mindmap\n    n1(-"Plan: Q1"-)\n      n2["Hire"]')).toBe('Plan- Q1');
		expect(defaultPartName('mindmap\n    n1((" "))\n      n2["Hire"]'), 'a blank root').toBe('Hire');
		expect(defaultPartName('mindmap\n  root((Hand))\n    Child'), 'a hand-written mind map').toBeNull();
	});

	it('has no name when no node has a label, or the diagram is one it cannot read', () => {
		expect(defaultPartName('flowchart LR\n  A --> B')).toBeNull();
		expect(defaultPartName('sequenceDiagram\n  Alice->>Bob: Hi (there)')).toBeNull();
		expect(defaultPartName('stateDiagram-v2\n  [*] --> Idle')).toBeNull();
		expect(defaultPartName('pie\n  "Dogs" : 3')).toBeNull();
		expect(defaultPartName('')).toBeNull();
	});
});
