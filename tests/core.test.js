const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const M = require("../core.js");

test("parses quoted CSV and drops blank lines", () => {
  const { rows, delimiter } = M.parse('﻿a;b\r\n"x;1";"say ""hi"""\r\n\r\n');
  assert.strictEqual(delimiter, ";");
  assert.deepStrictEqual(rows, [["a", "b"], ["x;1", 'say "hi"']]);
});

test("names columns, with fallbacks for blank headers", () => {
  assert.deepStrictEqual(M.columnNames([["Name", "", "Email"]], true), ["Name", "Column 2", "Email"]);
  assert.deepStrictEqual(M.columnNames([["a", "b"]], false), ["Column 1", "Column 2"]);
});

test("the tracker preset matches common column names", () => {
  const names = ["Submitted At", "Full Name", "Organisation", "E-mail Address", "Phone Number", "Message", "Lead Stage", "Next Contact"];
  const r = M.applyPreset(names, "simple-followup-tracker");
  assert.deepStrictEqual(r.missing, []);
  assert.deepStrictEqual(r.mapping.filter((m) => m.include).map((m) => `${m.sourceName}>${m.output}`),
    ["Full Name>name", "Organisation>company", "E-mail Address>email", "Phone Number>phone", "Lead Stage>status", "Next Contact>next_follow_up", "Message>notes"]);
  assert.deepStrictEqual(r.mapping.filter((m) => !m.include).map((m) => m.sourceName), ["Submitted At"]);
});

test("reports preset columns it can't find", () => {
  const r = M.applyPreset(["Contact", "Notes"], "simple-followup-tracker");
  assert.deepStrictEqual(r.missing, ["company", "email", "phone", "status", "next_follow_up"]);
});

test("renames, reorders, drops, and exports", () => {
  const rows = [["A", "B", "C"], ["1", "2", "3"], ["4", "5, six", "7"]];
  let mapping = M.identity(M.columnNames(rows, true));
  mapping = M.move(mapping, 2, -1);
  mapping[0] = { ...mapping[0], include: false };
  mapping[1] = { ...mapping[1], output: "See" };
  assert.strictEqual(M.stringify(M.transform(rows, mapping, true)), 'See,B\r\n3,2\r\n7,"5, six"\r\n');
});

test("checks for empty and duplicate names", () => {
  const mapping = [{ source: 0, output: "name", include: true }, { source: 1, output: "Name", include: true }, { source: 2, output: " ", include: true }];
  const r = M.check(mapping);
  assert.deepStrictEqual(Object.keys(r.columnErrors), ["1", "2"]);
  assert.ok(M.check(mapping.map((m) => ({ ...m, include: false }))).errors[0].includes("at least one"));
});

test("the sample file maps cleanly to the tracker preset", () => {
  const text = fs.readFileSync(path.join(__dirname, "..", "sample-data", "contact-form-export.csv"), "utf8");
  const { rows } = M.parse(text);
  const r = M.applyPreset(M.columnNames(rows, true), "simple-followup-tracker");
  const out = M.transform(rows, r.mapping, true);
  assert.deepStrictEqual(out[0], ["name", "company", "email", "phone", "status", "next_follow_up", "notes"]);
  assert.strictEqual(out.length, 7);
});
