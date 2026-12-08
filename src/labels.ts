// The label grammar, with no Obsidian or editor code, so the tests can run it in Node.
//
// A label is the last thing on a line, in brackets, on a heading, a paragraph, or a bullet:
//   ## Summary (written by Ada)
//   - A bullet (written by Ada, edited by Sam)
//   A paragraph (written by Ada and Sam)
// Roles: "written by" or "drafted by" (exactly one of the two), then optionally "edited by" and
// "approved by", each followed by a list of names. Only names from the settings count, and a
// person appears once per label. Anything else stays plain text.
//
// Reading is lenient: any case, roles in any order, and lists as "A, B", "A and B and C", or
// "A, B, and C". Writing is exact: lowercase roles in the order above, names as in the settings,
// and lists as "A", "A and B", "A, B, and C".

export type Action = "written" | "drafted" | "edited" | "approved";

// The order of the roles in a label, and in the menu.
export const ACTIONS: Action[] = ["written", "drafted", "edited", "approved"];

export interface Role {
	action: Action;
	people: string[];
}

// The roles of a label in order: written or drafted first, then edited, then approved.
export type Label = Role[];

export interface Found {
	from: number;   // where " (label)" starts in the line, the space before the bracket included
	to: number;     // the end of the line
	inner: string;  // the text between the brackets
	label: Label;
}

export const TRAILING_LABEL = /\s+\(([^()]*)\)\s*$/;
const ROLE = /(?:^|,\s*)(written|drafted|edited|approved)\s+by\s+/;
const LIST_SEPARATOR = /\s*,\s*(?:and\s+)?|\s+and\s+/i;

// "A", "A and B", "A, B, and C".
export function joinNames(names: string[]): string {
	if (names.length < 3) return names.join(" and ");
	return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

// The names in a list, spelled as in the settings, or null when one of them is not a person.
export function splitNames(text: string, people: string[]): string[] | null {
	const out: string[] = [];
	for (const part of text.trim().split(LIST_SEPARATOR)) {
		const name = people.find(p => p.toLowerCase() === part.trim().toLowerCase());
		if (!name) return null;
		out.push(name);
	}
	return out;
}

export function parseInner(inner: string, people: string[]): Label | null {
	const text = inner.trim();
	const marks: RegExpExecArray[] = [];
	const re = new RegExp(ROLE.source, "gi");
	for (let m = re.exec(text); m; m = re.exec(text)) marks.push(m);
	if (!marks.length || marks[0].index !== 0) return null;
	const roles = new Map<Action, string[]>();
	const seen = new Set<string>();
	for (let i = 0; i < marks.length; i++) {
		const action = marks[i][1].toLowerCase() as Action;
		if (roles.has(action)) return null;
		const start = marks[i].index + marks[i][0].length;
		const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
		const names = splitNames(text.slice(start, end), people);
		if (!names) return null;
		for (const name of names) {
			if (seen.has(name)) return null;
			seen.add(name);
		}
		roles.set(action, names);
	}
	if (roles.has("written") === roles.has("drafted")) return null;
	return ACTIONS.filter(a => roles.has(a)).map(a => ({ action: a, people: roles.get(a)! }));
}

export function formatLabel(label: Label): string {
	return label.map(role => `${role.action} by ${joinNames(role.people)}`).join(", ");
}

// The label at the end of a line, or null. The caller decides whether the line is text at all
// (outside a code block, outside the properties): see textLineSet.
export function findLabel(line: string, people: string[]): Found | null {
	const m = TRAILING_LABEL.exec(line);
	if (!m) return null;
	const label = parseInner(m[1], people);
	if (!label) return null;
	return { from: m.index, to: line.length, inner: m[1], label };
}

// The same line with its label replaced, added, or removed (inner = null).
// A trailing "\r" from a Windows file is kept.
export function relabel(line: string, people: string[], inner: string | null): string {
	const cr = line.endsWith("\r") ? "\r" : "";
	const body = cr ? line.slice(0, -1) : line;
	const found = findLabel(body, people);
	const base = found ? body.slice(0, found.from) : body.replace(/\s+$/, "");
	return (inner ? `${base} (${inner})` : base) + cr;
}

// Whether the menu lets this person be ticked or unticked for this role. Every label keeps at
// least one writer (or drafter) while it has editors or approvers, so the last writer can be
// neither unticked nor moved to another role then. Editing and approving need a writer.
export function canToggle(label: Label | null, action: Action, person: string): boolean {
	const first = label?.[0];
	const lastWriter = !!first && first.people.length === 1 && first.people[0] === person;
	if (action === "written" || action === "drafted") {
		return !(first && first.action === action && lastWriter && label!.length > 1);
	}
	return !!first && !lastWriter;
}

// The label after ticking or unticking one person for one role in the menu. Null means no label.
// - A person who gets a new role leaves their old one.
// - Ticking someone for written while the label is drafted, or the other way around, starts the
//   first role over with only that person. Editors and approvers stay.
// - Unticking the only writer of a label without editors or approvers removes the label.
export function toggle(label: Label | null, action: Action, person: string): Label | null {
	if (!canToggle(label, action, person)) return label;
	const roles: Label = (label ?? []).map(r => ({ action: r.action, people: [...r.people] }));
	const role = roles.find(r => r.action === action);
	if (role && role.people.includes(person)) {
		role.people = role.people.filter(p => p !== person);
		const rest = roles.filter(r => r.people.length);
		return rest.length ? rest : null;
	}
	if (action === "written" || action === "drafted") {
		if (!roles.length) return [{ action, people: [person] }];
		if (roles[0].action !== action) roles[0] = { action, people: [person] };
		else roles[0].people.push(person);
	} else if (role) {
		role.people.push(person);
	} else {
		roles.push({ action, people: [person] });
	}
	const target = roles.find(r => r.action === action)!;
	for (const r of roles) if (r !== target) r.people = r.people.filter(p => p !== person);
	return roles
		.filter(r => r.people.length)
		.sort((a, b) => ACTIONS.indexOf(a.action) - ACTIONS.indexOf(b.action));
}

// The indexes (from 0) of the lines that hold text: not inside the properties block at the top,
// and not inside a fenced code block, where a label is only an example.
export function textLineSet(lines: string[]): Set<number> {
	const out = new Set<number>();
	let i = 0;
	if (lines.length && lines[0].replace(/\r$/, "").trimEnd() === "---") {
		i = 1;
		while (i < lines.length && !/^(---|\.\.\.)\s*$/.test(lines[i])) i++;
		i++;
	}
	let fence: string | null = null;
	for (; i < lines.length; i++) {
		const line = lines[i];
		const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
		if (f) {
			if (!fence) fence = f[1];
			else if (f[1][0] === fence[0] && f[1].length >= fence.length && /^\s{0,3}[`~]+\s*$/.test(line)) fence = null;
			continue;
		}
		if (!fence) out.add(i);
	}
	return out;
}

// Whether a name can work in a label at all. The grammar splits lists on commas and " and ", and a
// label ends at a bracket.
export function isValidName(name: string): boolean {
	return !!name && name === name.trim() && !/[(),]/.test(name) && !/\sand\s/i.test(name);
}
