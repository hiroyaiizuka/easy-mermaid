import { type DiagramDefinition, findById, type NonEmpty } from '../diagram';
import { FLOWCHART } from './flowchart';
import { MINDMAP } from './mindmap';
import { SEQUENCE } from './sequence';
import { STATE } from './state';

export const DIAGRAMS: NonEmpty<DiagramDefinition> = [FLOWCHART, SEQUENCE, STATE, MINDMAP];

export function diagramDefinition(id: string): DiagramDefinition {
	return findById(DIAGRAMS, id, 'diagram type');
}
