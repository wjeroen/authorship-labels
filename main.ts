import { Editor, MarkdownView, Menu, MenuItem, Notice, Plugin, TFile, setIcon } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { AuthorshipSettingTab, AuthorshipSettings, DEFAULT_ICONS, DEFAULT_SETTINGS, FALLBACK_ICON } from "./src/settings";
import { editorExtension } from "./src/editor";
import { processReadingView } from "./src/reading";
import { defaultColorHex } from "./src/colors";
import {
	Label, Words, findLabel, formatLabel, isValidName, isValidRole, relabel, textLineSet, toggle,
} from "./src/labels";

type Apply = (next: Label | null) => void;

export default class AuthorshipLabels extends Plugin {
	settings: AuthorshipSettings;
	// Goes up when the settings change, so the editor draws its icons again.
	version = 0;
	// Where the last right click was, so the right-click menu acts on the line under the mouse.
	private lastContextMenu: { x: number; y: number; time: number } | null = null;

	async onload() {
		await this.loadSettings();
		this.addSettingTab(new AuthorshipSettingTab(this.app, this));
		this.registerEditorExtension(editorExtension(this));
		this.registerMarkdownPostProcessor((el, ctx) => processReadingView(this, el, ctx));
		this.addCommand({
			id: "set-line-label",
			name: "Set the label of this line",
			editorCallback: editor => this.labelFromCommand(editor, editor.getCursor().line),
		});
		this.registerDomEvent(document, "contextmenu", evt => {
			this.lastContextMenu = { x: evt.clientX, y: evt.clientY, time: Date.now() };
		}, { capture: true });
		this.registerEvent(this.app.workspace.on("editor-menu", (menu, editor) => this.addToEditorMenu(menu, editor)));
	}

	people(): string[] {
		return this.settings.people.map(p => p.name);
	}

	// The names and role words a label can use.
	words(): Words {
		return { people: this.people(), roles: this.settings.roles.map(r => r.word) };
	}

	iconFor(action: string): string {
		return this.settings.roles.find(r => r.word === action)?.icon || FALLBACK_ICON;
	}

	colorFor(name: string): string {
		return this.settings.people.find(p => p.name === name)?.color ?? defaultColorHex(name);
	}

	// The icons that stand in for a label: one per person per role, each in that person's color.
	labelElement(inner: string, label: Label): HTMLElement {
		const span = createSpan({ cls: "authorship-label", attr: { "aria-label": `(${inner})` } });
		for (const role of label) {
			for (const person of role.people) {
				const icon = span.createSpan({ cls: "authorship-label-icon" });
				setIcon(icon, this.iconFor(role.action));
				icon.style.color = this.colorFor(person);
			}
		}
		return span;
	}

	// The roles and the people to tick, then "Remove label". By default each role is a heading with
	// the people under it. With the "People in submenus" setting, each role has a submenu.
	// The menu stays open after a tick and updates its ticks in place, so several people can be
	// ticked in a row. A click outside closes it.
	fillLabelMenu(menu: Menu, start: Label | null, apply: Apply) {
		const people = this.people();
		if (!people.length) {
			menu.addItem(item => item.setTitle("Add people in the settings first").setDisabled(true));
			return;
		}
		const roles = this.settings.roles.map(r => r.word);
		let current = start;
		const ticks: { item: MenuItem; action: string; person: string }[] = [];
		let remove: MenuItem | null = null;
		const refresh = () => {
			for (const t of ticks) setTick(t.item, !!current?.find(r => r.action === t.action)?.people.includes(t.person));
			remove?.setDisabled(!current);
		};
		roles.forEach((action, i) => {
			let target = menu;
			if (i > 0 && !this.settings.submenus) menu.addSeparator();
			menu.addItem(item => {
				item.setTitle(`${action.charAt(0).toUpperCase()}${action.slice(1)} by`).setIcon(this.iconFor(action));
				const sub = this.settings.submenus ? submenu(item) : null;
				if (sub) target = sub;
				else asHeading(item, menu);
			});
			for (const person of people) {
				target.addItem(item => {
					item.setTitle(person).onClick(() => {
						keepOpenOnce(target);
						current = toggle(current, action, person, roles);
						apply(current);
						refresh();
					});
					ticks.push({ item, action, person });
				});
			}
		});
		menu.addSeparator();
		menu.addItem(item => {
			remove = item;
			item.setTitle("Remove label").setIcon("x").onClick(() => apply(null));
		});
		refresh();
	}

	showLabelMenu(at: MouseEvent | { x: number; y: number }, current: Label | null, apply: Apply) {
		const menu = new Menu();
		this.fillLabelMenu(menu, current, apply);
		if (at instanceof MouseEvent) menu.showAtMouseEvent(at);
		else menu.showAtPosition(at);
	}

	// The right-click menu gets one "Authorship label" item, with the roles in a submenu.
	private addToEditorMenu(menu: Menu, editor: Editor) {
		const line = this.lineUnderMenu(editor);
		const target = this.labelTarget(editor, line);
		if (!target) return;
		const apply: Apply = next => this.relabelEditorLine(editor, line, next);
		menu.addItem(item => {
			item.setSection("authorship-labels").setTitle("Authorship label").setIcon("parentheses");
			const sub = submenu(item);
			if (sub) this.fillLabelMenu(sub, target.current, apply);
			else item.onClick(() => this.showLabelMenu(this.cursorPosition(editor), target.current, apply));
		});
	}

	// The line a right click landed on. Obsidian does not always move the cursor there first.
	private lineUnderMenu(editor: Editor): number {
		const cm = (editor as any).cm as EditorView | undefined;
		const click = this.lastContextMenu;
		if (cm && click && Date.now() - click.time < 1000) {
			const pos = cm.posAtCoords({ x: click.x, y: click.y });
			if (pos !== null) return cm.state.doc.lineAt(pos).number - 1;
		}
		return editor.getCursor().line;
	}

	// The current label of a line that can carry one, or null when the line is empty or not text.
	private labelTarget(editor: Editor, line: number): { current: Label | null } | null {
		const lines = editor.getValue().split("\n");
		const text = (lines[line] ?? "").replace(/\r$/, "");
		if (!text.trim() || !textLineSet(lines).has(line)) return null;
		return { current: findLabel(text, this.words())?.label ?? null };
	}

	private labelFromCommand(editor: Editor, line: number) {
		const target = this.labelTarget(editor, line);
		if (!target) {
			new Notice("Put the cursor on a heading, a paragraph, or a bullet.");
			return;
		}
		this.showLabelMenu(this.cursorPosition(editor), target.current, next => this.relabelEditorLine(editor, line, next));
	}

	// Where the cursor is on screen, for a menu opened from a command.
	private cursorPosition(editor: Editor): { x: number; y: number } {
		const cm = (editor as any).cm as EditorView | undefined;
		const coords = cm?.coordsAtPos(cm.state.selection.main.head);
		if (coords) return { x: coords.left, y: coords.bottom };
		return { x: window.innerWidth / 2, y: window.innerHeight / 3 };
	}

	private relabelEditorLine(editor: Editor, line: number, next: Label | null) {
		const old = editor.getLine(line);
		const updated = relabel(old, this.words(), next ? formatLabel(next) : null);
		if (updated !== old) editor.setLine(line, updated);
	}

	private openEditor(file: TFile): Editor | null {
		let editor: Editor | null = null;
		this.app.workspace.iterateAllLeaves(leaf => {
			if (!editor && leaf.view instanceof MarkdownView && leaf.view.file?.path === file.path) editor = leaf.view.editor;
		});
		return editor;
	}

	// A note's text, from its open editor when it has one, so unsaved changes count.
	async noteText(file: TFile): Promise<string> {
		const editor = this.openEditor(file);
		return editor ? editor.getValue() : this.app.vault.cachedRead(file);
	}

	// Change one line of a note, through its open editor when it has one, so nothing unsaved is lost.
	async relabelLine(file: TFile, line: number, next: Label | null) {
		const inner = next ? formatLabel(next) : null;
		const words = this.words();
		const editor = this.openEditor(file);
		if (editor) {
			const old = editor.getLine(line);
			const updated = relabel(old, words, inner);
			if (updated !== old) editor.setLine(line, updated);
			return;
		}
		await this.app.vault.process(file, data => {
			const lines = data.split("\n");
			if (line < lines.length) lines[line] = relabel(lines[line], words, inner);
			return lines.join("\n");
		});
	}

	async loadSettings() {
		const saved = (await this.loadData()) ?? {};
		const people = Array.isArray(saved.people) ? saved.people : [];
		this.settings = {
			people: people
				.filter((p: any) => p && typeof p.name === "string" && isValidName(p.name))
				.map((p: any) => ({ name: p.name, color: typeof p.color === "string" && p.color ? p.color : defaultColorHex(p.name) })),
			roles: loadRoles(saved),
			submenus: typeof saved.submenus === "boolean" ? saved.submenus : DEFAULT_SETTINGS.submenus,
		};
	}

	async saveSettings() {
		await this.saveData(this.settings);
		this.refresh();
	}

	// Draw every open note again with the new settings.
	refresh() {
		this.version++;
		this.app.workspace.iterateAllLeaves(leaf => {
			if (leaf.view instanceof MarkdownView) {
				leaf.view.previewMode.rerender(true);
				(leaf.view.editor as any).cm?.dispatch({});
			}
		});
	}
}

// The roles from the settings. Settings from before roles could be changed had only an icon per
// default role, so those icons carry over.
function loadRoles(saved: any): AuthorshipSettings["roles"] {
	if (!Array.isArray(saved.roles)) {
		return DEFAULT_SETTINGS.roles.map(r => ({ word: r.word, icon: saved.icons?.[r.word] || DEFAULT_ICONS[r.word] }));
	}
	const seen = new Set<string>();
	const out: AuthorshipSettings["roles"] = [];
	for (const r of saved.roles) {
		if (!r || typeof r.word !== "string" || !isValidRole(r.word) || seen.has(r.word.toLowerCase())) continue;
		seen.add(r.word.toLowerCase());
		out.push({ word: r.word, icon: typeof r.icon === "string" && r.icon ? r.icon : FALLBACK_ICON });
	}
	return out;
}

// A submenu for a menu item. Obsidian's own editor menu uses submenus, but the function is not in
// the public API, so without it the caller falls back to a flat menu.
function submenu(item: MenuItem): Menu | null {
	const fn = (item as any).setSubmenu;
	return typeof fn === "function" ? (fn.call(item) as Menu) : null;
}

// A role heading in a flat menu: styled as a label where Obsidian has setIsLabel, and a click on it
// keeps the menu open.
function asHeading(item: MenuItem, menu: Menu) {
	const fn = (item as any).setIsLabel;
	if (typeof fn === "function") fn.call(item, true);
	else item.setDisabled(true);
	item.onClick(() => keepOpenOnce(menu));
}

// A check mark that can come and go while the menu is open. Obsidian's setChecked(false) detaches
// the check mark, and a later setChecked(true) does not put it back, because Obsidian expects a menu
// to close after one click. So the detached check mark is put back here.
function setTick(item: MenuItem, on: boolean) {
	item.setChecked(on);
	const mark = (item as any).checkIconEl as HTMLElement | undefined;
	const dom = (item as any).dom as HTMLElement | undefined;
	if (on && mark && dom && !mark.isConnected) dom.appendChild(mark);
}

// Obsidian closes a menu right after an item's click handler, with menu.hide(). This skips that one
// call. If Obsidian stops making it, the timeout puts hide back, so the menu never gets stuck open.
function keepOpenOnce(menu: Menu) {
	const own = menu as any;
	own.hide = () => {
		delete own.hide;
		return menu;
	};
	window.setTimeout(() => {
		if (Object.prototype.hasOwnProperty.call(own, "hide")) delete own.hide;
	}, 0);
}
