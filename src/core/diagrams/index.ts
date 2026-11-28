import type { DiagramDefinition } from '../diagram';
import { FLOWCHART } from './flowchart';

export const DIAGRAMS: readonly DiagramDefinition[] = [FLOWCHART];

export function diagramDefinition(id: string): DiagramDefinition {
	const definition = DIAGRAMS.find((d) => d.id === id);
	if (!definition) throw new Error(`Unknown diagram type: ${id}`);
	return definition;
}
