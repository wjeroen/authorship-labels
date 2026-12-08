# Authorship Labels

An Obsidian plugin that shows who wrote each part of a note. You put a label in brackets at the end of a heading, a paragraph, or a bullet, and the plugin shows it as small colored icons. Click the icons to change the label.

```
## Summary (written by Ada)
## Hooks (written by Ada, edited by Sam)
- A bullet Sam checked without changes (written by Ada, approved by Sam)
A paragraph you both wrote (written by Ada and Sam)
```

The label is plain text, so it stays readable anywhere else, for example after pasting into Google Docs, or for an AI assistant that reads the note. It works well next to [Annotation Review](https://github.com/wjeroen/annotation-review), and each plugin works without the other.

## The labels

| Label | Meaning |
| --- | --- |
| (written by Ada) | Ada wrote it |
| (drafted by Ada) | A scaffold Ada made, meant to become someone else's text |
| (written by Ada, edited by Sam) | Ada's text with Sam's changes |
| (written by Ada, approved by Sam) | Sam checked Ada's text and changed nothing |
| (written by Ada and Sam) | They wrote it together |

Each role can name several people: `Ada and Sam`, or `Ada, Sam, and Kim`. A label can have an editor and an approver at the same time: `(written by Ada, edited by Sam, approved by Kim)`. A draft has no editors or approvers.

The plugin only draws the icons. What a label covers is up to the people and the AI that read the note. A suggestion: a heading's label covers its section, a subheading follows the heading above it unless it has its own label, and a paragraph or bullet follows its heading unless it has its own.

## What you see

- One icon per person per role: what they did (written, drafted, edited, approved), in their color. `(written by Ada and Sam)` shows two pens.
- Hover the icons to see the full label.
- In Live Preview, the raw label comes back while the cursor is on that line, so you can edit it as text. Source mode always shows the raw text.

## Changing a label

- Click the icons, in Live Preview or Reading view. The menu has Written by, Drafted by, Edited by, and Approved by, each with a submenu where you tick people on or off, and Remove label. Each tick closes the menu.
- Right-click any heading, paragraph, or bullet and choose **Authorship label**. The same submenus are there, also for a line without a label yet.
- Or run **Set the label of this line** or **Set the label of the heading above** from the command palette. The menu opens at the cursor.

Greyed out in the menu: Edited by and Approved by when the label is a draft or there is no label yet, and a writer under Edited by or Approved by. Unticking the last writer removes the label. Ticking someone under Written by on a draft, or under Drafted by on written text, starts a new label with only that person.

## When a label stays plain text

Only these shapes turn into icons: `written by A`, `drafted by A`, and `written by A` followed by `, edited by B`, `, approved by C`, or both, in that order. A list of names reads `A and B` or `A, B, and C`. Only names from the settings count, and each person appears once per label. The label must be the last thing on the line, and it must not be inside a code block, inline code, or the properties. So `(written by Paul Graham)` stays text unless Paul Graham is in your settings.

## Settings

- **People**: the names that count, each with a color. A new person starts with the color Annotation Review would give the same name, so both plugins match until you pick a color. On a phone, tapping the color opens a picker with sliders. A name cannot contain commas, brackets, or the word "and" between spaces.
- **Icons**: a Lucide icon name per action, with a preview. Defaults: written `pen-line`, drafted `square-dashed-text`, edited `square-pen`, approved `circle-check`.

## Install

Through [BRAT](https://github.com/TfTHacker/obsidian42-brat): in BRAT's settings, choose **Add beta plugin** and enter `wjeroen/authorship-labels`. BRAT then keeps it up to date, on a phone too. Then add your names under People in this plugin's settings.

To build it yourself: `npm install`, then `npm run build`, and copy `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/authorship-labels/`.
