import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aiPrompt, PROMPT_REQUEST } from '../src/core/ai-prompt';
import { DIAGRAMS, diagramDefinition } from '../src/core/diagrams';
import { COLON_ESCAPE, LABEL_ESCAPES } from '../src/core/label';
import { receiveDiagram } from '../src/core/receive';
import { skillExamples } from './skill-examples';

// 「Copy AI prompt」の依頼文。図の種類の定義から組むので、GUI が書く形と説明書（SKILL.md）からずれたら、ここが落ちる。

const SKILL = readFileSync(new URL('../skills/easy-mermaid/SKILL.md', import.meta.url), 'utf8');

/** 依頼文の中の ```<language> ブロックの中身。 */
function fenced(prompt: string, language: string): string[] {
	return [...prompt.matchAll(new RegExp(`\`\`\`${language}\\n([\\s\\S]*?)\\n\`\`\``, 'g'))].map(([, body]) => body ?? '');
}

describe('aiPrompt', () => {
	for (const definition of DIAGRAMS) {
		const direction = definition.directions?.[1]?.id ?? '';
		const prompt = aiPrompt(definition, direction);

		describe(definition.name, () => {
			it('lists every node shape and link style, with its id and the line the GUI writes', () => {
				for (const shape of definition.shapes) {
					expect(prompt, shape.id).toContain(`- ${shape.name}: \`${shape.line('n1', 'Label')}\``);
					expect(prompt, shape.id).toContain(`\`"${shape.id}"\``);
				}
				if (definition.structure !== 'graph') return;
				for (const style of definition.links) {
					expect(prompt, style.id).toContain(`- ${style.name}: \`${style.line('n1', 'n2', '')}\`, \`${style.line('n1', 'n2', 'Label')}\``);
					expect(prompt, style.id).toContain(`\`"${style.id}"\``);
				}
				for (const end of [...(definition.linkEnds?.from ?? []), ...(definition.linkEnds?.to ?? [])]) expect(prompt).toContain(`\`${end.id}\``);
			});

			it('has a Mermaid example and a JSON example that the receiver opens as this type, in the chosen direction', () => {
				const [mermaid] = fenced(prompt, 'mermaid');
				const [json] = fenced(prompt, 'json');
				for (const example of [mermaid, json]) {
					const reception = receiveDiagram(example ?? '');
					expect(reception.status === 'ok' && [reception.diagram.type, reception.diagram.direction], example).toEqual([definition.id, direction]);
				}
				expect(fenced(prompt, 'mermaid')).toHaveLength(1);
			});

			it('names the header lines, the escapes, and ends with the line the user fills in', () => {
				const [first, ...rest] = definition.header(direction);
				expect(prompt).toContain(`\`${first}\``);
				for (const line of rest) expect(prompt).toContain(`\`    ${line}\``);
				for (const [, entity] of LABEL_ESCAPES) expect(prompt).toContain(`→ \`${entity}\``);
				expect(prompt.includes(COLON_ESCAPE), 'only types with labels outside quotes escape ":"').toBe(definition.id === 'sequence' || definition.id === 'state');
				expect(prompt, 'escapes are not escaped again').toContain('Do not escape the `#` and `;` of an escape again.');
				expect(prompt).toContain('Reply with one ```mermaid block and nothing else');
				expect(prompt.endsWith(`\n${PROMPT_REQUEST}`)).toBe(true);
			});
		});
	}

	it('tells the JSON writer the rules the receiver holds it to: empty labels for label-less shapes, no spaces around unquoted labels', () => {
		const state = aiPrompt(diagramDefinition('state'), 'TB');
		expect(state).toContain('A `"choice"` has `"label": ""`.');
		expect(state).toContain('Labels have no spaces at either end.');
		expect(aiPrompt(diagramDefinition('flowchart'), 'TB')).not.toContain('Labels have no spaces at either end.');
		// The JSON the prompt describes, with a choice, opens.
		const json = { type: 'state', direction: 'TB', nodes: [{ id: 'n1', label: 'Ready?', shape: 'choice' }], links: [] };
		expect(receiveDiagram(JSON.stringify(json)).status, 'a labelled choice is refused').toBe('refused');
		expect(receiveDiagram(JSON.stringify({ ...json, nodes: [{ id: 'n1', label: '', shape: 'choice' }] })).status).toBe('ok');
	});

	it('falls back to the first direction when the setting is not one the type offers', () => {
		const reception = receiveDiagram(fenced(aiPrompt(DIAGRAMS[0], 'XX'), 'mermaid')[0] ?? '');
		expect(reception.status === 'ok' && reception.diagram.direction).toBe('TB');
	});
});

describe('aiPrompt and skills/easy-mermaid/SKILL.md', () => {
	const opens = skillExamples(SKILL).filter((example) => example.expect === 'opens' && example.language === 'mermaid');

	it('gives, for each type, an example the receiver reads as the same type as the SKILL.md example', () => {
		const typeOf = (source: string) => {
			const reception = receiveDiagram(source);
			return reception.status === 'ok' ? reception.diagram.type : `refused: ${source}`;
		};
		const fromPrompts = DIAGRAMS.map((definition) => typeOf(fenced(aiPrompt(definition, 'LR'), 'mermaid')[0] ?? ''));
		expect(fromPrompts).toEqual(opens.map(({ source }) => typeOf(source)));
	});

	it('writes every line form that SKILL.md also lists, so the guide and the prompt say the same', () => {
		for (const definition of DIAGRAMS) {
			const prompt = aiPrompt(definition, 'TB');
			const label = definition.id === 'sequence' || definition.id === 'state' ? 'Name' : 'Label';
			for (const shape of definition.shapes) {
				expect(SKILL, shape.id).toContain(`\`${shape.line('n1', label)}`);
				expect(prompt, shape.id).toContain(`\`${shape.line('n1', 'Label')}\``);
			}
			if (definition.structure !== 'graph') continue;
			for (const style of definition.links) {
				const bare = `\`${style.line('n1', 'n2', '')}`;
				expect(SKILL, style.id).toContain(bare);
				expect(prompt, style.id).toContain(bare);
			}
		}
	});

	it('states the same escapes as SKILL.md', () => {
		const escapes = (text: string) => text.split('\n').find((line) => line.includes('Escape these characters in labels:')) ?? '';
		// SKILL.md は全部の種類を 1 か所で書くので、`:` の決まりに種類の名前が添えてある。文字の表と `:` の決まりを比べる。
		const parts = (line: string) => [line.replace(/^- /, '').split(/\.( In labels|$)/)[0], line.match(/also escape `:` → `[^`]+`, and trim spaces at both ends\./)?.[0]];
		const skill = parts(escapes(SKILL));
		expect(skill.every(Boolean)).toBe(true);
		expect(parts(escapes(aiPrompt(diagramDefinition('sequence'), '')))).toEqual(skill);
		expect(parts(escapes(aiPrompt(DIAGRAMS[0], 'TB')))).toEqual([skill[0], undefined]);
	});
});
