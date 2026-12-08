// The label grammar, with no Obsidian or editor code, so the tests can run it in Node.
//
// A label is the last thing on a line, in brackets, on a heading, a paragraph, or a bullet:
//   ## Summary (written by Ada)
//   - A bullet (written by Ada, edited by Sam)
//   A paragraph (written by Ada and Sam)
// A label is one or more roles, separated by commas. A role is a role word from the settings,
// "by", and a list of names from the settings. Each role appears once per label, and each name once
// per role. Anything else stays plain text.
//
// Reading is lenient: any case, roles in any order, and lists as "A, B", "A and B and C", or
// "A, B, and C". Writing is exact: roles in the order of the settings, words and names as spelled
// there, and lists as "A", "A and B", "A, B, and C".

// The words a label can use: the people, and the role words in the order the settings give them.
export interface Words {
	people: string[];
	roles: string[];
}

export const DEFAULT_ROLES = ["written", "drafted", "edited", "approved"];

export interface Role {
	action: string;   // a role word as spelled in the settings
	people: string[];
}

// The roles of a label, in the order of the settings.
export type Label = Role[];

export interface Found {
	from: number;   // where " (label)" starts in the line, the space before the bracket included
	to: number;     // the end of the line
	inner: string;  // the text between the brackets
	label: Label;
}

export const TRAILING_LABEL = /\s+\(([^()]*)\)\s*$/;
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

// Finds the start of each role in a label: the beginning or a comma, then a role word and "by".
function rolePattern(roles: string[]): RegExp | null {
	if (!roles.length) return null;
	const words = [...roles]
		.sort((a, b) => b.length - a.length)
		.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"));
	return new RegExp(`(?:^|,\\s*)(${words.join("|")})\\s+by\\s+`, "gi");
}

function byRoleOrder(roles: string[]) {
	return (a: Role, b: Role) => roles.indexOf(a.action) - roles.indexOf(b.action);
}

export function parseInner(inner: string, words: Words): Label | null {
	const text = inner.trim();
	const re = rolePattern(words.roles);
	if (!re) return null;
	const marks: RegExpExecArray[] = [];
	for (let m = re.exec(text); m; m = re.exec(text)) marks.push(m);
	if (!marks.length || marks[0].index !== 0) return null;
	const label: Label = [];
	for (let i = 0; i < marks.length; i++) {
		const action = words.roles.find(r => r.toLowerCase() === marks[i][1].replace(/\s+/g, " ").toLowerCase());
		if (!action || label.some(r => r.action === action)) return null;
		const start = marks[i].index + marks[i][0].length;
		const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
		const names = splitNames(text.slice(start, end), words.people);
		if (!names || new Set(names).size !== names.length) return null;
		label.push({ action, people: names });
	}
	return label.sort(byRoleOrder(words.roles));
}

export function formatLabel(label: Label): string {
	return label.map(role => `${role.action} by ${joinNames(role.people)}`).join(", ");
}

// The label at the end of a line, or null. The caller decides whether the line is text at all
// (outside a code block, outside the properties): see textLineSet.
export function findLabel(line: string, words: Words): Found | null {
	const m = TRAILING_LABEL.exec(line);
	if (!m) return null;
	const label = parseInner(m[1], words);
	if (!label) return null;
	return { from: m.index, to: line.length, inner: m[1], label };
}

// The same line with its label replaced, added, or removed (inner = null).
// A trailing "\r" from a Windows file is kept.
export function relabel(line: string, words: Words, inner: string | null): string {
	const cr = line.endsWith("\r") ? "\r" : "";
	const body = cr ? line.slice(0, -1) : line;
	const found = findLabel(body, words);
	const base = found ? body.slice(0, found.from) : body.replace(/\s+$/, "");
	return (inner ? `${base} (${inner})` : base) + cr;
}

// The label after ticking or unticking one person for one role in the menu. A tick changes only
// that person in that role. Null means no label: the last tick was removed.
export function toggle(label: Label | null, action: string, person: string, roles: string[]): Label | null {
	const out: Label = (label ?? []).map(r => ({ action: r.action, people: [...r.people] }));
	const role = out.find(r => r.action === action);
	if (role && role.people.includes(person)) role.people = role.people.filter(p => p !== person);
	else if (role) role.people.push(person);
	else out.push({ action, people: [person] });
	const rest = out.filter(r => r.people.length).sort(byRoleOrder(roles));
	return rest.length ? rest : null;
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

// Whether a name or a role word can work in a label at all. The grammar splits lists on commas and
// " and ", finds roles by " by ", and a label ends at a bracket.
export function isValidName(name: string): boolean {
	return !!name && name === name.trim() && !/[(),]/.test(name) && !/\s(and|by)\s/i.test(` ${name} `);
}

export const isValidRole = isValidName;
