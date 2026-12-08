import { App, Modal, setIcon } from "obsidian";
import { hexToHsl, hslToHex } from "./colors";

// A color picker for phones, where the native color input is poor. The settings row shows a
// swatch. Tapping it opens a sheet with a preview, three sliders for hue, saturation, and
// lightness, each drawn as a gradient of what it would give, and a hex field. Desktop keeps the
// native picker. Adapted from Annotation Review, so both plugins pick colors the same way.
export class MobileColorPicker {
	private readonly swatch: HTMLElement;
	private color: string;

	constructor(
		private readonly app: App,
		controlEl: HTMLElement,
		private readonly name: () => string,
		value: string,
		private readonly onChange: (hex: string) => void,
		private readonly icon: string,
	) {
		this.color = value;
		this.swatch = controlEl.createEl("button", { cls: "authorship-color-swatch", attr: { "aria-label": "Pick a color" } });
		this.swatch.style.backgroundColor = value;
		this.swatch.addEventListener("click", evt => {
			evt.preventDefault();
			new ColorModal(this.app, this.name(), this.color, this.icon, hex => {
				this.color = hex;
				this.swatch.style.backgroundColor = hex;
				this.onChange(hex);
			}).open();
		});
	}
}

class ColorModal extends Modal {
	private hex: string;

	constructor(
		app: App,
		private readonly name: string,
		private readonly initial: string,
		private readonly icon: string,
		private readonly onDone: (hex: string) => void,
	) {
		super(app);
		this.hex = initial;
	}

	onOpen() {
		this.modalEl.addClass("authorship-color-modal");
		this.titleEl.setText(this.name ? `Color for ${this.name}` : "Color");
		const { contentEl } = this;
		let [h, s, l] = hexToHsl(this.hex);

		// The icon shows how the color looks in a label, the square shows the color itself.
		const preview = contentEl.createDiv({ cls: "authorship-color-preview" });
		const icon = preview.createSpan({ cls: "authorship-color-preview-icon" });
		setIcon(icon, this.icon);
		const square = preview.createDiv({ cls: "authorship-color-preview-square" });

		const sliders = {} as Record<"h" | "s" | "l", HTMLInputElement>;
		const slider = (key: "h" | "s" | "l", label: string, max: number) => {
			const row = contentEl.createDiv({ cls: "authorship-color-row" });
			row.createDiv({ cls: "authorship-color-label", text: label });
			const input = row.createEl("input", {
				cls: "authorship-color-slider",
				attr: { type: "range", min: "0", max: String(max), step: "1" },
			});
			input.addEventListener("input", () => {
				const v = Number(input.value);
				if (key === "h") h = v;
				else if (key === "s") s = v;
				else l = v;
				update();
			});
			sliders[key] = input;
		};
		slider("h", "Hue", 360);
		slider("s", "Saturation", 100);
		slider("l", "Lightness", 100);

		const hexRow = contentEl.createDiv({ cls: "authorship-color-row" });
		hexRow.createDiv({ cls: "authorship-color-label", text: "Hex" });
		const hexInput = hexRow.createEl("input", {
			cls: "authorship-color-hex",
			attr: { type: "text", maxlength: "7", spellcheck: "false", autocapitalize: "off", autocomplete: "off" },
		});
		hexInput.addEventListener("change", () => {
			const typed = hexInput.value.trim().toLowerCase();
			if (/^#[0-9a-f]{6}$/.test(typed)) [h, s, l] = hexToHsl(typed);
			update();
		});

		const buttons = contentEl.createDiv({ cls: "modal-button-container" });
		buttons.createEl("button", { cls: "mod-cta", text: "Done" }).addEventListener("click", () => this.close());

		// Each track shows what moving that slider would give, and every thumb shows the current
		// color. Both go through CSS variables, because inline styles cannot reach pseudo elements.
		const update = () => {
			this.hex = hslToHex(h, s, l);
			icon.style.color = this.hex;
			square.style.backgroundColor = this.hex;
			hexInput.value = this.hex;
			sliders.h.value = String(h);
			sliders.s.value = String(s);
			sliders.l.value = String(l);
			const hues = Array.from({ length: 13 }, (_, i) => `hsl(${i * 30}, ${s}%, ${l}%)`).join(", ");
			const tracks = {
				h: `linear-gradient(to right, ${hues})`,
				s: `linear-gradient(to right, hsl(${h}, 0%, ${l}%), hsl(${h}, 100%, ${l}%))`,
				l: `linear-gradient(to right, hsl(${h}, ${s}%, 0%), hsl(${h}, ${s}%, 50%), hsl(${h}, ${s}%, 100%))`,
			};
			for (const key of ["h", "s", "l"] as const) {
				sliders[key].style.setProperty("--authorship-track", tracks[key]);
				sliders[key].style.setProperty("--authorship-thumb", this.hex);
			}
		};
		update();
	}

	// Closing by any route keeps the color. There is nothing to cancel back to.
	onClose() {
		this.contentEl.empty();
		if (this.hex !== this.initial) this.onDone(this.hex);
	}
}
