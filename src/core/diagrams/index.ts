import { type DiagramDefinition, findById, type NonEmpty } from '../diagram';
import { FLOWCHART } from './flowchart';
import { SEQUENCE } from './sequence';
import { STATE } from './state';

export const DIAGRAMS: NonEmpty<DiagramDefinition> = [FLOWCHART, SEQUENCE, STATE];

export function diagramDefinition(id: string): DiagramDefinition {
	return findById(DIAGRAMS, id, 'diagram type');
}
