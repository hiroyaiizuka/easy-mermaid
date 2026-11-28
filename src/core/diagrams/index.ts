import type { DiagramDefinition, NonEmpty } from '../diagram';
import { FLOWCHART } from './flowchart';

export const DIAGRAMS: NonEmpty<DiagramDefinition> = [FLOWCHART];

export function diagramDefinition(id: string): DiagramDefinition {
	const definition = DIAGRAMS.find((d) => d.id === id);
	if (!definition) throw new Error(`Unknown diagram type: ${id}`);
	return definition;
}
