// Live Preview: the label at the end of a heading, paragraph, or bullet becomes icons, unless the
// cursor is on that line, so the raw text is there to edit. Source mode always shows the raw text.

import { RangeSetBuilder, Text } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, ViewPlugin, ViewUpdate, WidgetType } from "@codemirror/view";
import { editorLivePreviewField } from "obsidian";
import type AuthorshipLabels from "../main";
import { Found, findLabel, formatLabel, relabel, textLineSet } from "./labels";

class LabelWidget extends WidgetType {
	constructor(private found: Found, private plugin: AuthorshipLabels) {
		super();
	}

	eq(other: LabelWidget): boolean {
		return other.found.inner === this.found.inner && other.plugin.version === this.plugin.version;
	}

	toDOM(view: EditorView): HTMLElement {
		const span = this.plugin.labelElement(this.found.inner, this.found.label);
		// Without this, the click would first move the cursor onto the line and unfold the raw text.
		span.addEventListener("mousedown", e => {
			e.preventDefault();
			e.stopPropagation();
		});
		// A left or a right click opens the label menu.
		const open = (e: MouseEvent) => {
			e.preventDefault();
			e.stopPropagation();
			// Find the line at click time, because the note may have changed since this was drawn.
			// Keep its number, because the first tick redraws the icons and this span is gone then.
			const lineNumber = view.state.doc.lineAt(view.posAtDOM(span)).number;
			this.plugin.showLabelMenu(e, this.found.label, next => {
				if (lineNumber > view.state.doc.lines) return;
				const line = view.state.doc.line(lineNumber);
				const updated = relabel(line.text, this.plugin.words(), next ? formatLabel(next) : null);
				if (updated !== line.text) view.dispatch({ changes: { from: line.from, to: line.to, insert: updated } });
			});
		};
		span.addEventListener("click", open);
		span.addEventListener("contextmenu", open);
		return span;
	}

	ignoreEvent(): boolean {
		return true;
	}
}

export function editorExtension(plugin: AuthorshipLabels) {
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			private doc: Text | null = null;
			private textLines = new Set<number>();
			private version = -1;

			constructor(view: EditorView) {
				this.decorations = this.build(view);
			}

			update(u: ViewUpdate) {
				if (u.docChanged || u.selectionSet || u.viewportChanged || this.version !== plugin.version
					|| u.startState.field(editorLivePreviewField, false) !== u.state.field(editorLivePreviewField, false)) {
					this.decorations = this.build(u.view);
				}
			}

			build(view: EditorView): DecorationSet {
				this.version = plugin.version;
				const builder = new RangeSetBuilder<Decoration>();
				const words = plugin.words();
				if (!words.people.length || !view.state.field(editorLivePreviewField, false)) return builder.finish();
				const doc = view.state.doc;
				if (doc !== this.doc) {
					this.doc = doc;
					this.textLines = textLineSet(doc.toJSON());
				}
				const ranges = view.state.selection.ranges;
				for (const { from, to } of view.visibleRanges) {
					let pos = from;
					while (pos <= to) {
						const line = doc.lineAt(pos);
						if (this.textLines.has(line.number - 1)) {
							const found = findLabel(line.text, words);
							const touched = ranges.some(r => r.from <= line.to && r.to >= line.from);
							if (found && !touched) {
								builder.add(line.from + found.from, line.from + found.to,
									Decoration.replace({ widget: new LabelWidget(found, plugin) }));
							}
						}
						pos = line.to + 1;
					}
				}
				return builder.finish();
			}
		},
		{ decorations: v => v.decorations },
	);
}
