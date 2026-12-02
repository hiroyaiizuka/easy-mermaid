// 毎日の lint。Obsidian の推奨ルール（eslint-plugin-obsidianmd）に、整形のルール（@stylistic）を足したもの。
// `npm run format`、Claude の編集後フック、コミット前フックが、ここに書いたルールで eslint --fix をかける。
// リリース前の審査ゲートは eslint.review.config.mjs（`npm run review:obsidian`）で、こちらとは別。
import obsidianmd from 'eslint-plugin-obsidianmd';
import { DEFAULT_BRANDS } from 'eslint-plugin-obsidianmd/dist/lib/rules/ui/brands.js';
import stylistic from '@stylistic/eslint-plugin';
import globals from 'globals';
import { globalIgnores, defineConfig } from 'eslint/config';

export default defineConfig(
	globalIgnores([
		'node_modules',
		'dist',
		'main.js',
		'e2e',
		'e2e-results',
		'scripts/*',
		'*.mjs',
		'*.mts',
		'versions.json',
		'package.json',
		'package-lock.json',
		'tsconfig.json',
		'obsidian-review.json',
		'test-vault',
		'tmp',
		'!scripts/check-part.mjs',
	]),
	{
		languageOptions: {
			globals: {
				...globals.browser,
			},
			parserOptions: {
				projectService: {
					allowDefaultProject: ['manifest.json', 'scripts/check-part.mjs'],
				},
				tsconfigRootDir: import.meta.dirname,
				extraFileExtensions: ['.json'],
			},
		},
	},
	...obsidianmd.configs.recommended,
	// プラグインではなく、release.yml が Node で回す scripts/check-changelog.mjs を、Node から起動して試すテスト。
	{
		files: ['tests/check-changelog.test.ts'],
		languageOptions: { globals: globals.node },
		rules: { 'obsidianmd/no-nodejs-modules': 'off' },
	},
	// エージェントが Node で動かす検証コマンド（scripts/check-part.mjs が cli/check-part.ts を束ねて動かす）と、それを Node から起動して試すテスト、skills/easy-mermaid/SKILL.md を読んで比べるテスト。main.js には入らない。
	{
		files: ['cli/**/*.ts', 'scripts/check-part.mjs', 'tests/check-part.test.ts', 'tests/skill.test.ts', 'tests/ai-prompt.test.ts'],
		languageOptions: { globals: globals.node },
		rules: { 'obsidianmd/no-nodejs-modules': 'off' },
	},
	// 既定の設定フォルダの名前を 1 か所に置く 2 つのファイル。Vault の外から読むので Vault#configDir は無い（--config-dir で変える）。行ごとの無効化は Obsidian の設定が禁じている。
	{
		files: ['cli/check-part.ts', 'tests/check-part.test.ts'],
		rules: { 'obsidianmd/hardcoded-config-path': 'off' },
	},
	// 「Claude Code」は製品の名前（Anthropic の Claude Code）。コマンド名「Ask Claude Code for a diagram」はオーナーが決めた（2026-12-02）。
	// 既定の一覧には「Claude」しか無く、「Code」を小文字にせよと出るので、既定の一覧に足す。審査（eslint.review.config.mjs）は既定のままなので、そちらには警告が出る（落ちない）。
	{
		files: ['src/**/*.ts'],
		rules: { 'obsidianmd/ui/sentence-case': ['warn', { enforceCamelCaseLower: true, brands: [...DEFAULT_BRANDS, 'Claude Code'] }] },
	},
	{
		files: ['src/**/*.ts', 'tests/**/*.ts', 'cli/**/*.ts', 'scripts/check-part.mjs'],
		...stylistic.configs.customize({
			indent: 'tab',
			quotes: 'single',
			semi: true,
			braceStyle: '1tbs',
			arrowParens: true,
		}),
	},
);
