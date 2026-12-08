import { Editor, MarkdownView, Menu, MenuItem, Notice, Plugin, TFile, setIcon } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { ACTION_NAMES, AuthorshipSettingTab, AuthorshipSettings, DEFAULT_SETTINGS } from "./src/settings";
import { editorExtension } from "./src/editor";
import { processReadingView } from "./src/reading";
import { defaultColorHex } from "./src/colors";
import {
	ACTIONS, Label, canToggle, findLabel, formatLabel, headingLineAbove, isValidName, relabel, textLineSet, toggle,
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
		this.addCommand({
			id: "set-label",
			name: "Set the label of the heading above",
			editorCallback: editor => {
				const line = headingLineAbove(editor.getValue().split("\n"), editor.getCursor().line);
				if (line < 0) new Notice("There is no heading above the cursor.");
				else this.labelFromCommand(editor, line);
			},
		});
		this.registerDomEvent(document, "contextmenu", evt => {
			this.lastContextMenu = { x: evt.clientX, y: evt.clientY, time: Date.now() };
		}, { capture: true });
		this.registerEvent(this.app.workspace.on("editor-menu", (menu, editor) => this.addToEditorMenu(menu, editor)));
	}

	people(): string[] {
		return this.settings.people.map(p => p.name);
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
				setIcon(icon, this.settings.icons[role.action]);
				icon.style.color = this.colorFor(person);
			}
		}
		return span;
	}

	// One item per role, each with a submenu that ticks people on and off, then "Remove label".
	fillLabelMenu(menu: Menu, current: Label | null, apply: Apply) {
		const people = this.people();
		if (!people.length) {
			menu.addItem(item => item.setTitle("Add people in the settings first").setDisabled(true));
			return;
		}
		for (const action of ACTIONS) {
			const role = current?.find(r => r.action === action);
			const open = people.some(p => canToggle(current, action, p));
			let sub = null as Menu | null;
			menu.addItem(item => {
				item.setTitle(`${ACTION_NAMES[action]} by`).setIcon(this.settings.icons[action]);
				if (open) sub = submenu(item);
				// Without submenus, this item is only a heading for the people under it.
				if (!sub) item.setDisabled(true);
			});
			if (!open) continue;
			for (const person of people) {
				(sub ?? menu).addItem(item => item
					.setTitle(sub ? person : `${ACTION_NAMES[action]} by ${person}`)
					.setChecked(!!role?.people.includes(person))
					.setDisabled(!canToggle(current, action, person))
					.onClick(() => apply(toggle(current, action, person))));
			}
		}
		if (current) {
			menu.addSeparator();
			menu.addItem(item => item.setTitle("Remove label").setIcon("x").onClick(() => apply(null)));
		}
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
		return { current: findLabel(text, this.people())?.label ?? null };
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
		const updated = relabel(old, this.people(), next ? formatLabel(next) : null);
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
		const people = this.people();
		const editor = this.openEditor(file);
		if (editor) {
			const old = editor.getLine(line);
			const updated = relabel(old, people, inner);
			if (updated !== old) editor.setLine(line, updated);
			return;
		}
		await this.app.vault.process(file, data => {
			const lines = data.split("\n");
			if (line < lines.length) lines[line] = relabel(lines[line], people, inner);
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
			icons: Object.assign({}, DEFAULT_SETTINGS.icons, saved.icons),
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

// A submenu for a menu item. Obsidian's own editor menu uses submenus, but the function is not in
// the public API, so without it the caller falls back to a flat menu.
function submenu(item: MenuItem): Menu | null {
	const fn = (item as any).setSubmenu;
	return typeof fn === "function" ? (fn.call(item) as Menu) : null;
}
