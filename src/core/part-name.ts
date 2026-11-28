/** Name used when the person leaves the name empty, before a number is added. */
export const FALLBACK_PART_NAME = 'Mermaid part';
/** Room for `.md` and a folder path under the usual 255-byte file name limit. */
export const MAX_PART_NAME_LENGTH = 200;

// No OS allows `\ / : * ? " < > |` in a file name; `# ^ [ ]` break wikilinks.
const FORBIDDEN = /[\\/:*?"<>|#^[\]]/g;
const CONTROL = /\p{Cc}/gu;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

/** Turns what the person typed into a name safe for a note file, or null when nothing usable is left. */
export function toPartName(input: string): string | null {
	let name = input
		.normalize('NFC')
		.replace(/\s+/g, ' ')
		.replace(CONTROL, '')
		.replace(FORBIDDEN, '-')
		.replace(/^[\s.]+/, '');
	name = trimEnd(Array.from(name).slice(0, MAX_PART_NAME_LENGTH).join(''));
	if (!name) return null;
	return name.replace(WINDOWS_RESERVED, (_, base: string, dot: string) => `${base}_${dot}`);
}

function trimEnd(name: string): string {
	return name.replace(/[\s.]+$/, '');
}

/** The note in `existing` (file names in the parts folder) that already has `name`, compared without case. */
export function findTakenName(name: string, existing: readonly string[]): string | null {
	const wanted = `${name}.md`.normalize('NFC').toLowerCase();
	return existing.find((file) => file.normalize('NFC').toLowerCase() === wanted) ?? null;
}

/** `Mermaid part N` with the first N no note in `existing` uses. */
export function numberedPartName(existing: readonly string[]): string {
	for (let n = 1; ; n++) {
		const name = `${FALLBACK_PART_NAME} ${n}`;
		if (findTakenName(name, existing) === null) return name;
	}
}

// `id` followed by a shape: [..], (..), {..}, ((..)), [[..]], [(..)], ([..]), {{..}}, >..], with an optional quoted label.
const NODE_WITH_LABEL = /^\s*[\w-]+\s*(?:\[\[|\[\(|\(\[|\(\(|\{\{|[[({>])\s*"?([^"\])}]+?)"?\s*(?:\]\]|\)\]|\]\)|\)\)|\}\}|[\])}])/;

/** The name suggested for a block: the label of its first node, or the fallback. */
export function defaultPartName(source: string): string {
	const [, ...body] = source.split('\n');
	for (const line of body) {
		const label = line.match(NODE_WITH_LABEL)?.[1];
		const name = label === undefined ? null : toPartName(label);
		if (name) return name;
	}
	return FALLBACK_PART_NAME;
}
