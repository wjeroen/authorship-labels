// The label grammar, with no Obsidian or editor code, so the tests can run it in Node.
//
// A label is the last thing on a line, in brackets, on a heading, a paragraph, or a bullet:
//   ## Summary (written by Ada)
//   - A bullet (written by Ada, edited by Sam)
//   A paragraph (written by Ada and Sam)
// The shape is fixed:
//   written by NAMES[, edited by NAMES][, approved by NAMES]
//   drafted by NAMES
// NAMES is "A", "A and B", or "A, B, and C" (the comma before "and" is optional when reading).
// Only names from the settings count, and a person appears once per label.
// Anything else stays plain text.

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

const HEADING = /^#{1,6}\s/;
export const TRAILING_LABEL = /\s+\(([^()]*)\)\s*$/;
const INNER = /^(written|drafted) by (.+?)(?:, edited by (.+?))?(?:, approved by (.+?))?$/;

// "A", "A and B", "A, B, and C". The plugin always writes the comma before "and".
export function joinNames(names: string[], oxford = true): string {
	if (names.length < 3) return names.join(" and ");
	return `${names.slice(0, -1).join(", ")}${oxford ? "," : ""} and ${names[names.length - 1]}`;
}

// The names in a list, or null when the list is not written exactly as joinNames writes it.
// So "A, B" and "A and B and C" do not count.
export function splitNames(text: string): string[] | null {
	const names = text.split(/, and |, | and /);
	if (names.some(n => !n || n !== n.trim())) return null;
	return joinNames(names, true) === text || joinNames(names, false) === text ? names : null;
}

export function parseInner(inner: string, people: string[]): Label | null {
	const m = INNER.exec(inner);
	if (!m) return null;
	const first = m[1] as Action;
	// A draft that gets edited becomes your own text instead, so a draft has no other roles.
	if (first === "drafted" && (m[3] !== undefined || m[4] !== undefined)) return null;
	const label: Label = [];
	const seen = new Set<string>();
	const roles: [Action, string | undefined][] = [[first, m[2]], ["edited", m[3]], ["approved", m[4]]];
	for (const [action, text] of roles) {
		if (text === undefined) continue;
		const names = splitNames(text);
		if (!names) return null;
		for (const name of names) {
			if (!people.includes(name) || seen.has(name)) return null;
			seen.add(name);
		}
		label.push({ action, people: names });
	}
	return label;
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

// Whether the menu lets this person be ticked or unticked for this role. Editing and approving
// need a written label, and a writer cannot also edit or approve.
export function canToggle(label: Label | null, action: Action, person: string): boolean {
	if (action === "written" || action === "drafted") return true;
	const first = label?.[0];
	if (!first || first.action !== "written") return false;
	return !first.people.includes(person);
}

// The label after ticking or unticking one person for one role in the menu. Null means no label.
// - Unticking the last writer removes the whole label.
// - Ticking someone for written while the label is drafted, or the other way around, starts a new
//   label with only that person.
// - A person who gets a new role leaves their old one.
export function toggle(label: Label | null, action: Action, person: string): Label | null {
	if (!canToggle(label, action, person)) return label;
	const roles: Label = (label ?? []).map(r => ({ action: r.action, people: [...r.people] }));
	const first = roles[0];
	const role = roles.find(r => r.action === action);
	if (role && role.people.includes(person)) {
		role.people = role.people.filter(p => p !== person);
		if (role === first && !role.people.length) return null;
		return roles.filter(r => r.people.length);
	}
	if (action === "written" || action === "drafted") {
		if (!first || first.action !== action) return [{ action, people: [person] }];
		first.people.push(person);
	} else {
		if (role) role.people.push(person);
		else roles.push({ action, people: [person] });
	}
	for (const r of roles) if (r.action !== action) r.people = r.people.filter(p => p !== person);
	return roles
		.filter(r => r.people.length)
		.sort((a, b) => ACTIONS.indexOf(a.action) - ACTIONS.indexOf(b.action));
}

// The indexes (from 0) of the lines that hold text: not inside the properties block at the top,
// and not inside a fenced code block, where "# text" is a comment and a label is only an example.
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

// The text lines that are headings.
export function headingLineSet(lines: string[]): Set<number> {
	const out = new Set<number>();
	for (const i of textLineSet(lines)) if (HEADING.test(lines[i])) out.add(i);
	return out;
}

// The nearest real heading at or above a line, or -1.
export function headingLineAbove(lines: string[], line: number): number {
	const headings = headingLineSet(lines);
	for (let i = line; i >= 0; i--) if (headings.has(i)) return i;
	return -1;
}

// Whether a name can work in a label at all. The grammar splits lists on commas and " and ", and a
// label ends at a bracket.
export function isValidName(name: string): boolean {
	return !!name && name === name.trim() && !/[(),]/.test(name) && !/ and /.test(name);
}
