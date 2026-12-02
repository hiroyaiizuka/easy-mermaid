import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIAGRAMS } from '../src/core/diagrams';
import { receiveDiagram } from '../src/core/receive';
import { skillExamples } from './skill-examples';

// skills/easy-mermaid/SKILL.md はエージェントが読む説明書。見本と表が受け口の判定とずれたら、ここが落ちる。

const SKILL = readFileSync(new URL('../skills/easy-mermaid/SKILL.md', import.meta.url), 'utf8');
const examples = skillExamples(SKILL);
const opens = examples.filter((example) => example.expect === 'opens');
const refused = examples.filter((example) => example.expect === 'refused');

describe('skills/easy-mermaid/SKILL.md', () => {
	it('has an example that opens for each of the four diagram types, and one in Diagram JSON', () => {
		const types = opens.map(({ source }) => {
			const reception = receiveDiagram(source);
			return reception.status === 'ok' ? `${reception.format}:${reception.diagram.type}` : `refused: ${JSON.stringify(reception)}`;
		});
		expect(types).toEqual(['mermaid:flowchart', 'mermaid:sequence', 'mermaid:state', 'mermaid:mindmap', 'json:flowchart']);
	});

	it('writes each Mermaid example exactly as the GUI would write it back', () => {
		for (const { language, source } of opens.filter((example) => example.language === 'mermaid')) {
			const reception = receiveDiagram(source);
			expect(reception.status === 'ok' && reception.source, language).toBe(source);
		}
	});

	it('marks examples the GUI refuses, and each of them is refused', () => {
		expect(refused.length).toBeGreaterThanOrEqual(7);
		for (const { source } of refused) {
			expect(receiveDiagram(source).status, source).toBe('refused');
		}
	});

	it('lists every node shape and link style the GUI writes, in the form it writes them', () => {
		for (const definition of DIAGRAMS) {
			const label = definition.id === 'sequence' || definition.id === 'state' ? 'Name' : 'Label';
			for (const shape of definition.shapes) {
				const line = shape.line('n1', label);
				expect(SKILL, `${definition.id} ${shape.id}`).toContain(`| ${shape.name} | \`${line}`);
			}
			if (definition.structure !== 'graph') continue;
			const text = definition.id === 'flowchart' ? 'Label' : 'Text';
			for (const style of definition.links) {
				const bare = style.line('n1', 'n2', '');
				expect(SKILL, `${definition.id} ${style.id}`).toContain(`| ${style.name} | \`${bare}`);
				expect(SKILL).toContain(style.line('n1', 'n2', text).replace(/\|/g, '\\|'));
			}
		}
	});

	it('lists every id that Diagram JSON accepts', () => {
		for (const definition of DIAGRAMS) {
			const row = SKILL.split('\n').find((line) => line.startsWith(`| \`${definition.id}\` |`)) ?? '';
			for (const shape of definition.shapes) expect(row, definition.id).toContain(`\`${shape.id}\``);
			if (definition.structure === 'graph') for (const style of definition.links) expect(row, definition.id).toContain(`\`${style.id}\``);
			for (const direction of definition.directions ?? []) expect(SKILL).toContain(`\`${direction.id}\``);
		}
	});

	it('documents the first line of each type the GUI writes', () => {
		for (const definition of DIAGRAMS) {
			for (const direction of definition.directions?.map((d) => d.id) ?? ['']) {
				const [first] = definition.header(direction);
				expect(SKILL).toContain(definition.id === 'state' ? first : `\`${first}\``);
			}
		}
	});
});
