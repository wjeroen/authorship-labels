import { App, ColorComponent, Notice, Platform, PluginSettingTab, Setting, setIcon } from "obsidian";
import type AuthorshipLabels from "../main";
import { MobileColorPicker } from "./colorpicker";
import { defaultColorHex } from "./colors";
import { DEFAULT_ROLES, isValidName, isValidRole } from "./labels";

export interface Person {
	name: string;
	color: string;
}

export interface RoleSetting {
	word: string;  // the word before "by" in a label, such as "written"
	icon: string;  // a Lucide icon name
}

export interface AuthorshipSettings {
	people: Person[];
	roles: RoleSetting[];
	submenus: boolean;
}

export const DEFAULT_ICONS: Record<string, string> = {
	written: "pen-line",
	drafted: "square-dashed-text",
	edited: "square-pen",
	approved: "circle-check",
};

export const DEFAULT_SETTINGS: AuthorshipSettings = {
	people: [],
	roles: DEFAULT_ROLES.map(word => ({ word, icon: DEFAULT_ICONS[word] })),
	submenus: false,
};

export const FALLBACK_ICON = "circle";

const BAD_NAME = "A name cannot contain commas, brackets, or the words \"and\" or \"by\".";
const BAD_ROLE = "A role cannot contain commas, brackets, or the words \"and\" or \"by\", and each role needs its own word.";

export class AuthorshipSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: AuthorshipLabels) {
		super(app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		this.people(containerEl);
		this.roles(containerEl);
		this.menu(containerEl);
	}

	// One row per person: the name, an icon in their color, a color picker, and a remove button.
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
		const icon = () => settings.roles[0]?.icon || FALLBACK_ICON;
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
					setIcon(preview, icon());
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
					if (Platform.isMobile) new MobileColorPicker(this.app, into, () => row.name, row.color, pick, icon());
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

	// One row per role: the word, its icon with a preview, and buttons to move it up, move it down, or
	// remove it. The order is the order of the menu and of the roles in a label the plugin writes.
	private roles(containerEl: HTMLElement) {
		const settings = this.plugin.settings;
		new Setting(containerEl)
			.setName("Roles")
			.setDesc("The roles a label can name, in the order the menu shows them and the plugin writes them. A role is the word before \"by\", such as \"written\" in (written by Ada). The icon is a Lucide icon name, as listed on lucide.dev. A label that uses a role you remove or rename turns back into plain text.")
			.setHeading();

		const rows = settings.roles.map(r => ({ word: r.word, icon: r.icon }));
		const list = containerEl.createDiv();
		const usable = () => {
			const seen = new Set<string>();
			return rows.filter(r => {
				const key = r.word.toLowerCase();
				if (!isValidRole(r.word) || seen.has(key)) return false;
				seen.add(key);
				return true;
			});
		};
		const save = async () => {
			settings.roles = usable().map(r => ({ word: r.word, icon: r.icon || FALLBACK_ICON }));
			await this.plugin.saveSettings();
		};
		const draw = () => {
			list.empty();
			rows.forEach((row, i) => {
				const setting = new Setting(list).setClass("authorship-role-row");
				setting.addText(text => {
					text.setPlaceholder("Role").setValue(row.word).onChange(async value => {
						row.word = value.trim();
						if (usable().includes(row)) await save();
					});
					text.inputEl.addEventListener("blur", () => {
						if (row.word && !usable().includes(row)) new Notice(BAD_ROLE);
					});
				});
				const preview = setting.controlEl.createSpan({ cls: "authorship-label-preview" });
				setIcon(preview, row.icon || FALLBACK_ICON);
				setting.addText(text => text.setPlaceholder("Icon").setValue(row.icon).onChange(async value => {
					row.icon = value.trim();
					preview.empty();
					setIcon(preview, row.icon || FALLBACK_ICON);
					await save();
				}));
				const move = async (to: number) => {
					rows.splice(to, 0, rows.splice(i, 1)[0]);
					draw();
					await save();
				};
				setting.addExtraButton(b => b.setIcon("arrow-up").setTooltip("Move up").setDisabled(i === 0).onClick(() => move(i - 1)));
				setting.addExtraButton(b => b.setIcon("arrow-down").setTooltip("Move down").setDisabled(i === rows.length - 1).onClick(() => move(i + 1)));
				setting.addExtraButton(b => b.setIcon("trash").setTooltip("Remove").onClick(async () => {
					rows.splice(i, 1);
					draw();
					await save();
				}));
			});
		};
		draw();
		new Setting(containerEl)
			.addButton(button => button.setButtonText("Add role").onClick(() => {
				rows.push({ word: "", icon: FALLBACK_ICON });
				draw();
			}))
			.addButton(button => button.setButtonText("Default roles").setTooltip("Put back written, drafted, edited, and approved, with their icons").onClick(async () => {
				rows.splice(0, rows.length, ...DEFAULT_SETTINGS.roles.map(r => ({ ...r })));
				draw();
				await save();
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
}
