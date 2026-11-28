import { type DiagramDefinition, findById, type NonEmpty } from '../diagram';
import { FLOWCHART } from './flowchart';

export const DIAGRAMS: NonEmpty<DiagramDefinition> = [FLOWCHART];

export function diagramDefinition(id: string): DiagramDefinition {
	return findById(DIAGRAMS, id, 'diagram type');
}
