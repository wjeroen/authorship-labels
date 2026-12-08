# Architecture

## Map

| File | What it does |
| --- | --- |
| `main.ts` | The plugin: the icon element, the menus (click, right-click, commands), loading the settings, writing a changed line back |
| `src/labels.ts` | The label grammar, with no Obsidian code: finding and parsing a label, writing one, ticking a person on or off (`toggle`), which lines hold text. The tests run this file |
| `src/colors.ts` | The default color of a name and hex conversion, with no Obsidian code |
| `src/editor.ts` | Live Preview: a CodeMirror view plugin that replaces each label with icons |
| `src/reading.ts` | Reading view: a post processor that replaces each label with icons and finds its source line on a click |
| `src/settings.ts` | Settings, defaults, and the settings tab with its People and Roles rows |
| `src/colorpicker.ts` | The phone's color picker, adapted from Annotation Review |
| `styles.css` | Icon size and spacing, the People rows, the phone's color picker |
| `tests/labels.mjs` | Tests for `src/labels.ts` and `src/colors.ts`, run by `npm test` |

## Design

- **The label is plain text.** It must survive copying into Google Docs and be readable by AI assistants, so the plugin only changes how it looks, never how it is stored.
- **Strict about words, lenient about form.** Only names and role words from the settings count, at the end of a line. That keeps ordinary text such as "(written by Paul Graham)" untouched, which matters because every line can carry a label. Case, list separators, and role order do not matter when reading. `formatLabel` writes one standard form, so the menu turns any accepted label into it.
- **Any text line.** There is no paragraph or bullet detection. `textLineSet` skips the properties block and fenced code blocks. Reading view looks at the direct text of headings, paragraphs, and list items, where the text ends the line (nothing, a line break, or a nested block follows).
- **The plugin draws labels and has no opinion about them.** Any combination of roles is a label, and the menu adds or removes exactly what is ticked. Roles are settings (a word and an icon), with written, drafted, edited, and approved as the defaults. What a label means is left to the reader, so the README has no reading rules.
- **No names in the plugin.** The People list starts empty. A new person's color is the hue hash Annotation Review uses, so the two plugins match without either one reading the other's settings.
- **One grammar for every caller.** `parseInner`, `formatLabel`, and `toggle` take the people and role words from the settings (`Words`), so the editor, Reading view, the menus, and the tests share one set of rules. The menu keeps the current label and updates its ticks in place after each click.
- **Writes go through the open editor** when the note is open, so an unsaved change in the editor is never overwritten. Otherwise `vault.process`.
- **The line is found when the menu opens.** The note may have changed since the icons were drawn, so the click asks for the line then. The line number is kept for later ticks, because the first tick redraws the icons and the clicked element is gone after that.

## Pitfalls

- A `mousedown` on the icons must be stopped, or CodeMirror moves the cursor onto the line first, which unfolds the raw label before the menu opens.
- Obsidian does not move the cursor on a right click, so the `editor-menu` event alone does not say which line was clicked. A `contextmenu` listener keeps the last click position, and `lineUnderMenu` turns it into a line.
- `MenuItem.setSubmenu` is not in the public API. It gives the role submenus and the "Authorship label" entry (Obsidian's own editor menu uses it). Without it, the menu is flat.
- `MenuItem.setChecked(false)` detaches the check mark, and a later `setChecked(true)` does not put it back, because Obsidian expects a menu to close after one click. `setTick` puts the detached check mark back.
- Obsidian closes a menu right after an item's click handler by calling `menu.hide()`. `keepOpenOnce` skips that one call so the menu stays open. A timeout puts `hide` back, so if Obsidian stops making the call, the next click outside still closes the menu.
- In Reading view, a click must find its line. `ctx.getSectionInfo` gives the section. Inside it, the labels on screen and the labeled lines match one to one, in order. Without section info (an embed) or when the counts differ, the line is matched by its label and the text before it.
- Callouts in Live Preview are drawn by the Reading view renderer, so their labels go through `src/reading.ts`, not `src/editor.ts`.
