import type { Choice, NonEmpty } from '../diagram';

/** フローチャートと状態遷移図で同じ 4 つ。設定「Default direction」の選択肢もこれ。 */
export const DIRECTIONS: NonEmpty<Choice> = [
	{ id: 'TB', name: 'Top to bottom' },
	{ id: 'LR', name: 'Left to right' },
	{ id: 'BT', name: 'Bottom to top' },
	{ id: 'RL', name: 'Right to left' },
];
