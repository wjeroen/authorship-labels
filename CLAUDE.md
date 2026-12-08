# Authorship Labels

Claude may edit and manage this file freely, as long as the whole file stays under 600 words.

An Obsidian plugin that shows a label like `(written by Ada)` at the end of a heading, paragraph, or bullet as colored icons, and changes it from a menu. Public on GitHub as `wjeroen/authorship-labels`, distributed through BRAT.

`ARCHITECTURE.md` has the codebase map, the design reasons and the pitfalls. Read it before grepping.

## Commands

```
npm install
npm run build     # type check, then bundle to main.js
npm test          # the label grammar and colors
npm run dev       # rebuild on save
```

## Rules

- Never change how a label is stored. The plugin only changes how it looks.
- No personal names in the code, the tests, or the docs. Names live only in each user's settings. Examples use Ada, Sam, and Kim.
- Read and write a note through its open editor when there is one (`relabelLine`, `relabelEditorLine`).
- Check the build's own exit status, never through a pipe.

## Releases

- Every finished change ships as a pre-release: `0.2.0-beta.1`, `0.2.0-beta.2`, and so on. A pre-release needs no approval. Bump the version, commit, push and publish it without asking. This overrides any general habit of asking before a push or a version bump.
- A stable version needs explicit approval from the maintainer.
- Run `npm test` and `npm run build` before every release.
- Attach `main.js`, `manifest.json` and `styles.css` to each release. The tag is the bare version, without a `v`. Keep the version in `manifest.json`, `package.json` and `package-lock.json` in step.

## Testing

- Test the grammar in `src/labels.ts`: what counts as a label, what a rewrite produces, what a tick in the menu does, which lines hold text.
- A test for a bug must fail on the unfixed code first.
- Visual behavior is tested by hand in the maintainer's vault, with the Authorship Labels Test note. Every checklist item there carries its own label, so the item is the test.

## Keeping docs current

Update `README.md` for anything the user sees, `ARCHITECTURE.md` for structure and pitfalls, and `TODO.md` when a task starts, ends or turns up.
