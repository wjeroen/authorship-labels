// Tests for the label grammar in src/labels.ts and the colors in src/colors.ts. Run with `npm test`.
import esbuild from "esbuild";
import { builtinModules } from "node:module";
import assert from "node:assert/strict";

const built = await esbuild.build({
	stdin: {
		contents: `export * from "./src/labels"; export * from "./src/colors";`,
		resolveDir: ".",
		loader: "ts",
	},
	bundle: true,
	format: "cjs",
	platform: "node",
	external: [...builtinModules],
	write: false,
});
const mod = { exports: {} };
new Function("module", "exports", "require", built.outputFiles[0].text)(mod, mod.exports, () => ({}));
const {
	parseInner, formatLabel, findLabel, relabel, toggle, splitNames, joinNames,
	textLineSet, isValidName, isValidRole, defaultColorHex, hueOf, hslToHex, hexToHsl, DEFAULT_ROLES,
} = mod.exports;

const people = ["Ada", "Sam", "Kim"];
const words = { people, roles: DEFAULT_ROLES };
const parse = inner => parseInner(inner, words);
const canonical = inner => {
	const label = parse(inner);
	return label === null ? null : formatLabel(label);
};
let failed = 0;
function test(name, fn) {
	try {
		fn();
		console.log(`ok   ${name}`);
	} catch (e) {
		failed++;
		console.log(`FAIL ${name}\n     ${e.message.split("\n").join("\n     ")}`);
	}
}

test("one role and two roles", () => {
	assert.deepEqual(parse("written by Ada"), [{ action: "written", people: ["Ada"] }]);
	assert.deepEqual(parse("written by Ada, edited by Sam"), [
		{ action: "written", people: ["Ada"] },
		{ action: "edited", people: ["Sam"] },
	]);
	assert.deepEqual(parse("drafted by Ada"), [{ action: "drafted", people: ["Ada"] }]);
});

test("several people per role", () => {
	assert.deepEqual(parse("written by Ada and Sam"), [{ action: "written", people: ["Ada", "Sam"] }]);
	assert.deepEqual(parse("written by Ada, Sam, and Kim"), [{ action: "written", people: ["Ada", "Sam", "Kim"] }]);
	assert.deepEqual(parse("written by Ada, edited by Sam and Kim"), [
		{ action: "written", people: ["Ada"] },
		{ action: "edited", people: ["Sam", "Kim"] },
	]);
});

test("any combination of roles counts", () => {
	assert.equal(canonical("edited by Sam"), "edited by Sam");
	assert.equal(canonical("approved by Sam"), "approved by Sam");
	assert.equal(canonical("drafted by Ada, edited by Sam"), "drafted by Ada, edited by Sam");
	assert.equal(canonical("drafted by Ada, written by Sam"), "written by Sam, drafted by Ada");
	assert.equal(canonical("written by Ada, edited by Ada"), "written by Ada, edited by Ada");
	assert.equal(canonical("written by Ada, edited by Sam, approved by Sam"), "written by Ada, edited by Sam, approved by Sam");
});

test("reading is lenient about case, lists, and order", () => {
	assert.equal(canonical("Written by Ada"), "written by Ada");
	assert.equal(canonical("written by ada"), "written by Ada");
	assert.equal(canonical("WRITTEN BY ADA, EDITED BY SAM"), "written by Ada, edited by Sam");
	assert.equal(canonical("written by Ada, Sam"), "written by Ada and Sam");
	assert.equal(canonical("written by Ada and Sam and Kim"), "written by Ada, Sam, and Kim");
	assert.equal(canonical("written by Ada, Sam and Kim"), "written by Ada, Sam, and Kim");
	assert.equal(canonical("written by Ada,  Sam,  and  Kim"), "written by Ada, Sam, and Kim");
	assert.equal(canonical("approved by Kim, written by Ada, edited by Sam"), "written by Ada, edited by Sam, approved by Kim");
});

test("what still stays plain text", () => {
	assert.equal(parse("written by Paul Graham"), null);
	assert.equal(parse("written by Ada and Paul Graham"), null);
	assert.equal(parse("written by Ada and ada"), null);
	assert.equal(parse("written by Ada, written by Sam"), null);
	assert.equal(parse("written by Ada and"), null);
	assert.equal(parse("written by Ada,"), null);
	assert.equal(parse("see notes, written by Ada"), null);
	assert.equal(parse("written by"), null);
	assert.equal(parse("translated by Ada"), null);
});

test("the roles come from the settings, in their order", () => {
	const custom = { people, roles: ["verified", "fact checked", "written"] };
	assert.equal(parseInner("approved by Ada", custom), null);
	assert.equal(formatLabel(parseInner("written by Ada, verified by Sam", custom)), "verified by Sam, written by Ada");
	assert.equal(formatLabel(parseInner("Fact  Checked by Kim", custom)), "fact checked by Kim");
	assert.equal(parseInner("written by Ada", { people, roles: [] }), null);
	const T2 = (inner, action, person) => formatLabel(toggle(parseInner(inner, custom), action, person, custom.roles));
	assert.equal(T2("written by Ada", "verified", "Sam"), "verified by Sam, written by Ada");
});

test("lists are written with the comma before and", () => {
	assert.equal(joinNames(["Ada"]), "Ada");
	assert.equal(joinNames(["Ada", "Sam"]), "Ada and Sam");
	assert.equal(joinNames(["Ada", "Sam", "Kim"]), "Ada, Sam, and Kim");
	assert.deepEqual(splitNames("ada, SAM", people), ["Ada", "Sam"]);
	assert.equal(splitNames("Ada, Bob", people), null);
	for (const inner of ["written by Ada", "drafted by Ada and Sam", "written by Ada, edited by Sam, approved by Kim"]) {
		assert.equal(canonical(inner), inner);
	}
});

test("a label at the end of any line counts", () => {
	assert.ok(findLabel("## Summary (written by Ada)", words));
	assert.ok(findLabel("###### Deep (written by Sam)  ", words));
	assert.ok(findLabel("A paragraph (written by Ada)", words));
	assert.ok(findLabel("- A bullet (written by Ada, edited by Sam)", words));
	assert.ok(findLabel("    - [ ] A nested task (written by Kim)", words));
	assert.ok(findLabel("> A quote (written by Ada)", words));
	assert.equal(findLabel("A paragraph (written by Ada) and more", words), null);
	assert.equal(findLabel("Inline code `(written by Ada)`", words), null);
	assert.equal(findLabel("(written by Ada)", words), null);
});

test("the range covers the space before the bracket", () => {
	const line = "- Hooks (written by Ada, approved by Sam)";
	const f = findLabel(line, words);
	assert.equal(line.slice(0, f.from), "- Hooks");
	assert.equal(f.to, line.length);
	assert.equal(f.inner, "written by Ada, approved by Sam");
});

test("relabel replaces, adds and removes", () => {
	assert.equal(relabel("## A (written by Ada)", words, "written by Sam"), "## A (written by Sam)");
	assert.equal(relabel("## A  ", words, "drafted by Ada"), "## A (drafted by Ada)");
	assert.equal(relabel("## A (written by Ada)", words, null), "## A");
	assert.equal(relabel("## A (see notes)", words, "written by Ada"), "## A (see notes) (written by Ada)");
	assert.equal(relabel("- A bullet (Written by ada, Sam)", words, "written by Ada"), "- A bullet (written by Ada)");
	assert.equal(relabel("A paragraph", words, "written by Ada and Sam"), "A paragraph (written by Ada and Sam)");
});

test("relabel keeps a Windows line ending", () => {
	assert.equal(relabel("## A (written by Ada)\r", words, null), "## A\r");
});

const T = (inner, action, person) => {
	const next = toggle(inner === null ? null : parse(inner), action, person, DEFAULT_ROLES);
	return next === null ? null : formatLabel(next);
};

test("a tick changes only that person in that role", () => {
	assert.equal(T(null, "written", "Ada"), "written by Ada");
	assert.equal(T(null, "edited", "Ada"), "edited by Ada");
	assert.equal(T("written by Ada", "written", "Sam"), "written by Ada and Sam");
	assert.equal(T("written by Ada and Sam", "written", "Kim"), "written by Ada, Sam, and Kim");
	assert.equal(T("written by Ada and Sam", "written", "Ada"), "written by Sam");
	assert.equal(T("written by Ada", "edited", "Ada"), "written by Ada, edited by Ada");
	assert.equal(T("written by Ada, edited by Sam", "written", "Ada"), "edited by Sam");
	assert.equal(T("written by Ada, edited by Sam", "approved", "Sam"), "written by Ada, edited by Sam, approved by Sam");
	assert.equal(T("written by Ada, edited by Sam", "drafted", "Kim"), "written by Ada, drafted by Kim, edited by Sam");
});

test("unticking the last person removes the label", () => {
	assert.equal(T("written by Ada", "written", "Ada"), null);
	assert.equal(T("edited by Sam", "edited", "Sam"), null);
});

test("every toggle result reads back as the same label", () => {
	const starts = [null, "written by Ada", "drafted by Sam", "written by Ada and Sam, edited by Kim", "edited by Ada, approved by Kim"];
	for (const start of starts) {
		for (const action of DEFAULT_ROLES) {
			for (const person of people) {
				const out = T(start, action, person);
				if (out !== null) assert.equal(canonical(out), out, `${start} + ${action} ${person} gave "${out}"`);
			}
		}
	}
});

test("names and role words that cannot work in a label", () => {
	assert.ok(isValidRole("verified"));
	assert.ok(isValidRole("fact checked"));
	assert.equal(isValidRole("checked by"), false);
	assert.equal(isValidName("Stand by Me"), false);
	assert.ok(isValidName("Ada"));
	assert.ok(isValidName("Alex M"));
	assert.ok(isValidName("Alexander"));
	assert.equal(isValidName("Ada, Sam"), false);
	assert.equal(isValidName("Tom and Jerry"), false);
	assert.equal(isValidName("Tom AND Jerry"), false);
	assert.equal(isValidName("Ada (AI)"), false);
	assert.equal(isValidName(""), false);
	assert.equal(isValidName(" Ada"), false);
});

test("lines inside properties and code blocks do not count", () => {
	const lines = ["---", "# a yaml comment", "---", "# Title", "```bash", "# a shell comment", "```", "## Real", "~~~", "# no", "~~~", "text"];
	assert.deepEqual([...textLineSet(lines)], [3, 7, 11]);
});

test("a longer fence is only closed by a fence as long", () => {
	const lines = ["````", "```", "# inside", "````", "# outside"];
	assert.deepEqual([...textLineSet(lines)], [4]);
});

test("default colors match the hue hash, and hex round trips", () => {
	assert.equal(hexToHsl(defaultColorHex("Ada"))[0], hueOf("Ada"));
	assert.deepEqual(hexToHsl(hslToHex(200, 60, 40)), [200, 60, 40]);
	assert.equal(hslToHex(0, 100, 50), "#ff0000");
});

if (failed) {
	console.log(`\n${failed} failed`);
	process.exit(1);
}
console.log("\nall passed");
