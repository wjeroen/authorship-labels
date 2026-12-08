// Colors without Obsidian code, so the tests can run them in Node.

// A stable hue per name. It is the same hash Annotation Review uses for an author without a chosen
// color, so a person looks the same in both plugins until you pick a color.
export function hueOf(name: string): number {
	let a = 0;
	for (let i = 0; i < name.length; i++) a = (a * 31 + name.charCodeAt(i)) | 0;
	let b = 0;
	for (let i = name.length - 1; i >= 0; i--) b = (b * 37 + name.charCodeAt(i)) | 0;
	return ((a ^ b) >>> 0) % 360;
}

// The color a name gets before anyone picks one, as hex, which is what the color pickers use.
export function defaultColorHex(name: string): string {
	return hslToHex(hueOf(name), 55, 50);
}

export function hslToHex(h: number, s: number, l: number): string {
	const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
	const f = (n: number) => {
		const k = (n + h / 30) % 12;
		const c = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
		return Math.round(255 * c).toString(16).padStart(2, "0");
	};
	return `#${f(0)}${f(8)}${f(4)}`;
}

export function hexToHsl(hex: string): [number, number, number] {
	let h = hex.replace("#", "");
	if (h.length === 3) h = h.split("").map(c => c + c).join("");
	const n = parseInt(h, 16);
	const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255);
	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l = (max + min) / 2;
	if (max === min) return [0, 0, Math.round(l * 100)];
	const d = max - min;
	const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
	let hue: number;
	if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0)) * 60;
	else if (max === g) hue = ((b - r) / d + 2) * 60;
	else hue = ((r - g) / d + 4) * 60;
	return [Math.round(hue), Math.round(s * 100), Math.round(l * 100)];
}
