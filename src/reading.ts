// Reading view: the label at the end of a rendered heading, paragraph line, or bullet becomes icons.

import { MarkdownPostProcessorContext, TFile } from "obsidian";
import type AuthorshipLabels from "../main";
import { TRAILING_LABEL, findLabel, parseInner, textLineSet } from "./labels";

// What may follow the label's text for it to be at the end of its line: nothing, a line break, or
// a block such as the nested list of a bullet.
const LINE_END = new Set(["BR", "UL", "OL", "DIV", "P", "BLOCKQUOTE"]);

export function processReadingView(plugin: AuthorshipLabels, el: HTMLElement, ctx: MarkdownPostProcessorContext) {
	const people = plugin.people();
	if (!people.length) return;
	el.querySelectorAll("h1, h2, h3, h4, h5, h6, p, li").forEach(block => {
		// The label must be text of the block itself, not inside a link, bold text, or a tag.
		for (const node of Array.from(block.childNodes)) {
			if (node.nodeType !== Node.TEXT_NODE || !endsLine(node)) continue;
			const text = node.textContent ?? "";
			const m = TRAILING_LABEL.exec(text);
			if (!m) continue;
			const label = parseInner(m[1], people);
			if (!label) continue;
			const inner = m[1];
			const before = text.slice(0, m.index);
			node.textContent = before;
			const span = plugin.labelElement(inner, label);
			block.insertBefore(span, node.nextSibling);
			// A left or a right click opens the label menu. The source line is found at once, because
			// the first tick redraws the section and this span is gone then.
			const open = (e: MouseEvent) => {
				e.preventDefault();
				e.stopPropagation();
				const file = plugin.app.vault.getAbstractFileByPath(ctx.sourcePath);
				if (!(file instanceof TFile)) return;
				const line = sourceLine(plugin, file, ctx, el, span, inner, before);
				plugin.showLabelMenu(e, label, async next => {
					const n = await line;
					if (n >= 0) await plugin.relabelLine(file, n, next);
				});
			};
			span.addEventListener("click", open);
			span.addEventListener("contextmenu", open);
		}
	});
}

function endsLine(node: ChildNode): boolean {
	let next = node.nextSibling;
	while (next && next.nodeType === Node.TEXT_NODE && !(next.textContent ?? "").trim()) next = next.nextSibling;
	return !next || (next.nodeType === Node.ELEMENT_NODE && LINE_END.has((next as Element).tagName));
}

// The line in the note that a clicked label came from. Within its section, the labels on screen
// and the labeled lines in the note match one to one, in order. When they do not, or when there is
// no section (an embed, for instance), it is the first line with the same label whose text before
// the label ends with the text shown before the icons.
async function sourceLine(
	plugin: AuthorshipLabels, file: TFile, ctx: MarkdownPostProcessorContext, el: HTMLElement,
	span: HTMLElement, inner: string, before: string,
): Promise<number> {
	const lines = (await plugin.noteText(file)).split("\n").map(l => l.replace(/\r$/, ""));
	const people = plugin.people();
	const info = ctx.getSectionInfo(el);
	const text = textLineSet(lines);
	const from = info ? info.lineStart : 0;
	const to = info ? Math.min(info.lineEnd, lines.length - 1) : lines.length - 1;
	const labeled: number[] = [];
	for (let i = from; i <= to; i++) if (text.has(i) && findLabel(lines[i], people)) labeled.push(i);
	const spans = Array.from(el.querySelectorAll(".authorship-label"));
	if (info && labeled.length === spans.length) {
		const i = labeled[spans.indexOf(span)];
		if (i !== undefined && findLabel(lines[i], people)?.inner === inner) return i;
	}
	const shown = before.trim();
	for (const i of labeled) {
		const found = findLabel(lines[i], people);
		if (found && found.inner === inner && lines[i].slice(0, found.from).trimEnd().endsWith(shown)) return i;
	}
	return -1;
}
