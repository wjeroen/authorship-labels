import { App, ColorComponent, Notice, Platform, PluginSettingTab, Setting, setIcon } from "obsidian";
import type AuthorshipLabels from "../main";
import { MobileColorPicker } from "./colorpicker";
import { defaultColorHex } from "./colors";
import { Action, isValidName } from "./labels";

export interface Person {
	name: string;
	color: string;
}

export interface AuthorshipSettings {
	people: Person[];
	submenus: boolean;
	icons: Record<Action, string>;
}

export const DEFAULT_SETTINGS: AuthorshipSettings = {
	people: [],
	submenus: false,
	icons: {
		written: "pen-line",
		drafted: "square-dashed-text",
		edited: "square-pen",
		approved: "circle-check",
	},
};

export const ACTION_NAMES: Record<Action, string> = {
	written: "Written",
	drafted: "Drafted",
	edited: "Edited",
	approved: "Approved",
};

const BAD_NAME = "A name cannot contain commas, brackets, or the word \"and\" between spaces.";

export class AuthorshipSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: AuthorshipLabels) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		this.people(containerEl);
		this.menu(containerEl);
		this.icons(containerEl);
	}

	// One row per person: the name, their icon in their color, a color picker, and a remove button.
	// Rows are edited in place and saved as a whole, so a name can be retyped without losing its
	// color. A new row has no picker until its name is in, on Enter or on leaving the field. The
	// picker then starts at the color the name would get on its own.
	private people(containerEl: HTMLElement) {
		const settings = this.plugin.settings;
		new Setting(containerEl)
			.setName("People")
			.setDesc("Only labels with these names turn into icons. Each person's icons have their color.")
			.setHeading();

		const rows = settings.people.map(p => ({ name: p.name, color: p.color, named: true }));
		const list = containerEl.createDiv();
		const save = async () => {
			settings.people = rows.filter(r => r.named && isValidName(r.name)).map(r => ({ name: r.name, color: r.color }));
			await this.plugin.saveSettings();
		};
		const draw = () => {
			list.empty();
			for (const row of rows) {
				const setting = new Setting(list).setClass("authorship-person-row");
				const control = setting.controlEl;
				let preview: HTMLElement | null = null;
				let slot: HTMLElement | null = null;
				const showPreview = () => {
					if (!preview) return;
					preview.empty();
					setIcon(preview, settings.icons.written);
					preview.style.color = row.color;
				};
				const pick = async (value: string) => {
					row.color = value;
					showPreview();
					await save();
				};
				// The native picker is a good dialog on desktop and a poor one on a phone, so the
				// phone gets sliders.
				const mountPicker = (into: HTMLElement) => {
					if (Platform.isMobile) new MobileColorPicker(this.app, into, () => row.name, row.color, pick, settings.icons.written);
					else new ColorComponent(into).setValue(row.color).onChange(pick);
				};
				const commitName = async () => {
					if (row.named || !row.name) return;
					if (!isValidName(row.name)) {
						new Notice(BAD_NAME);
						return;
					}
					row.named = true;
					row.color = defaultColorHex(row.name);
					showPreview();
					if (slot) mountPicker(slot);
					await save();
				};
				setting.addText(text => {
					text.setPlaceholder("Name").setValue(row.name).onChange(async value => {
						row.name = value.trim();
						if (!row.named) row.color = defaultColorHex(row.name);
						showPreview();
						if (row.named && isValidName(row.name)) await save();
					});
					text.inputEl.addEventListener("blur", () => {
						if (row.named && !isValidName(row.name)) new Notice(BAD_NAME);
						void commitName();
					});
					text.inputEl.addEventListener("keydown", evt => {
						if (evt.key !== "Enter") return;
						evt.preventDefault();
						void commitName();
					});
				});
				preview = control.createSpan({ cls: "authorship-person-preview" });
				showPreview();
				slot = control.createSpan({ cls: "authorship-color-slot" });
				if (row.named) mountPicker(slot);
				setting.addExtraButton(button => button.setIcon("trash").setTooltip("Remove").onClick(async () => {
					rows.splice(rows.indexOf(row), 1);
					draw();
					await save();
				}));
			}
		};
		draw();
		new Setting(containerEl).addButton(button => button.setButtonText("Add person").onClick(() => {
			rows.push({ name: "", color: "#888888", named: false });
			draw();
		}));
	}

	private menu(containerEl: HTMLElement) {
		new Setting(containerEl).setName("Menu").setHeading();
		new Setting(containerEl)
			.setName("People in submenus")
			.setDesc("Off: one menu with a heading per role and the names under it. On: a submenu per role, which keeps the menu short when you have many people.")
			.addToggle(t => t.setValue(this.plugin.settings.submenus).onChange(async v => {
				this.plugin.settings.submenus = v;
				await this.plugin.saveSettings();
			}));
	}

	private icons(containerEl: HTMLElement) {
		new Setting(containerEl)
			.setName("Icons")
			.setDesc("A Lucide icon name for each action, as listed on lucide.dev. The icon next to the field shows what you get.")
			.setHeading();
		for (const action of Object.keys(ACTION_NAMES) as Action[]) {
			const setting = new Setting(containerEl).setName(ACTION_NAMES[action]);
			const preview = setting.controlEl.createSpan({ cls: "authorship-label-preview" });
			setIcon(preview, this.plugin.settings.icons[action]);
			setting.addText(t => t.setValue(this.plugin.settings.icons[action]).onChange(async v => {
				this.plugin.settings.icons[action] = v.trim() || DEFAULT_SETTINGS.icons[action];
				preview.empty();
				setIcon(preview, this.plugin.settings.icons[action]);
				await this.plugin.saveSettings();
			}));
		}
	}
}
