# Authorship Labels

An Obsidian plugin that shows who wrote each part of a note. You put a label in brackets at the end of a heading, a paragraph, or a bullet, and the plugin shows it as small colored icons. Click the icons to change the label.

```
## Summary (written by Ada)
## Hooks (written by Ada, edited by Sam)
- A bullet (written by Ada, approved by Sam)
A paragraph (written by Ada and Sam)
```

The label is plain text, so it stays readable anywhere else, for example after pasting into Google Docs, or for an AI assistant that reads the note. It works well next to [Annotation Review](https://github.com/wjeroen/annotation-review), and each plugin works without the other.

## Labels

A label is one or more roles, separated by commas. A role is a role word, "by", and one or more names: `written by Ada`, `edited by Sam and Kim`, `approved by Ada, Sam, and Kim`. The default roles are written, drafted, edited, and approved. You can rename, add, remove, and reorder them in the settings.

Any combination of roles works, and the same person can have several roles: `(drafted by Ada, written by Sam)`, `(edited by Sam)`, `(written by Ada, edited by Ada)`. What a label means is up to you and the people who read your notes.

## What you see

- One icon per person per role: the role's icon, in the person's color. `(written by Ada and Sam)` shows two pens.
- Hover the icons to see the full label.
- In Live Preview, the raw label comes back while the cursor is on that line, so you can edit it as text. Source mode always shows the raw text.

## Changing a label

- Click or right-click the icons, in Live Preview or Reading view. The menu has a heading per role with your people under each, and Remove label. Each tick adds or removes only that person in that role. The menu stays open until you click outside it, so you can tick several people in a row.
- Right-click any heading, paragraph, or bullet and choose **Authorship label**. The same menu is there, also for a line without a label yet.
- Or run **Set the label of this line** from the command palette. The menu opens at the cursor.

Unticking the last person in a label removes the label.

## When a label stays plain text

Only role words and names from the settings count. Each role appears once per label, and each name once per role. The label must be the last thing on the line, and it must not be inside a code block, inline code, or the properties. So `(written by Paul Graham)` stays text unless Paul Graham is in your settings.

Reading is forgiving: case does not matter, the roles can come in any order, and a list can read `A, B`, `A and B and C`, or `A, B, and C`. So `(Written by ada, Sam)` counts. When you change a label from the menu, the plugin writes it in one standard form: roles in the order of the settings, words and names as spelled there, and lists as `A and B` or `A, B, and C`.

## Settings

- **People**: the names that count, each with a color. A new person starts with the color Annotation Review would give the same name, so both plugins match until you pick a color. On a phone, tapping the color opens a picker with sliders.
- **Roles**: the role words, each with a Lucide icon name and a preview, in the order of the menu. Rename a role (for example "approved" to "verified"), add one, remove one, or move it up or down. **Default roles** puts back written (`pen-line`), drafted (`square-dashed-text`), edited (`square-pen`), and approved (`circle-check`). A label that uses a role you remove or rename turns back into plain text.
- **People in submenus**: off by default, which gives the menu described above. On, each role gets a submenu with the people, which keeps the menu short when you have many people.

Names and role words cannot contain commas, brackets, or the words "and" or "by".

## Install

Through [BRAT](https://github.com/TfTHacker/obsidian42-brat): in BRAT's settings, choose **Add beta plugin** and enter `wjeroen/authorship-labels`. BRAT then keeps it up to date, on a phone too. Then add your names under People in this plugin's settings.

To build it yourself: `npm install`, then `npm run build`, and copy `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/authorship-labels/`.
