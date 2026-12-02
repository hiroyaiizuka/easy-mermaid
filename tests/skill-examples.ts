/** skills/easy-mermaid/SKILL.md の見本。印（ブロックの直前の `<!-- check-part: opens -->` か `refused`）で分ける。 */
export interface SkillExample {
	expect: 'opens' | 'refused';
	language: 'mermaid' | 'json';
	source: string;
}

/** 単体テスト（tests/skill.test.ts）と実機 E2E（e2e/specs/agent-parts.spec.ts）が、同じ読み方で見本を取り出す。 */
export function skillExamples(text: string): SkillExample[] {
	const marked = /<!-- check-part: (opens|refused) -->\n```(mermaid|json)\n([\s\S]*?)\n```\n/g;
	return [...text.matchAll(marked)].map(([, expect, language, source]) => ({
		expect: expect as SkillExample['expect'],
		language: language as SkillExample['language'],
		source: source ?? '',
	}));
}
