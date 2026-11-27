// CSV Column Mapper rules: reading and writing CSV, column mappings, presets,
// and building the output. No page code, so Node can test it.
const MapperCore = (() => {
  "use strict";

  // ---------- CSV ----------

  const DELIMITERS = [",", ";", "\t"];

  function detectDelimiter(body) {
    const counts = { ",": 0, ";": 0, "\t": 0 };
    let inQuotes = false;
    for (let i = 0; i < body.length; i += 1) {
      const char = body[i];
      if (char === '"') inQuotes = !inQuotes;
      else if (!inQuotes && (char === "\n" || char === "\r")) break;
      else if (!inQuotes && char in counts) counts[char] += 1;
    }
    return DELIMITERS.reduce((best, mark) => (counts[mark] > counts[best] ? mark : best), ",");
  }

  // Returns { rows, delimiter }. Handles quotes, doubled quotes, and line breaks in quotes.
  function parse(text) {
    const body = text.replace(/^﻿/, "");
    const delimiter = detectDelimiter(body);
    const rows = [];
    let row = [];
    let cell = "";
    let inQuotes = false;
    let started = false;
    for (let i = 0; i < body.length; i += 1) {
      const char = body[i];
      if (inQuotes) {
        if (char !== '"') cell += char;
        else if (body[i + 1] === '"') { cell += '"'; i += 1; }
        else inQuotes = false;
      } else if (char === '"' && cell === "") { inQuotes = true; started = true; }
      else if (char === delimiter) { row.push(cell); cell = ""; started = true; }
      else if (char === "\n" || char === "\r") {
        if (char === "\r" && body[i + 1] === "\n") i += 1;
        row.push(cell);
        rows.push(row);
        row = []; cell = ""; started = false;
      } else { cell += char; started = true; }
    }
    if (started || cell !== "") { row.push(cell); rows.push(row); }
    // Drop rows with no content at all (blank lines).
    return { rows: rows.filter((r) => r.some((c) => c.trim() !== "")), delimiter };
  }

  function stringify(rows) {
    const quote = (value) => (/[",\r\n]/.test(value) || /^\s|\s$/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
    return rows.map((row) => row.map((v) => quote(String(v ?? ""))).join(",")).join("\r\n") + "\r\n";
  }

  // ---------- Presets ----------

  const PRESETS = {
    "simple-followup-tracker": {
      label: "Simple Follow-up Tracker",
      note: "Columns the tracker imports. Only name is required.",
      columns: [
        { name: "name", synonyms: ["name", "full name", "contact", "contact name", "client", "client name", "lead", "lead name", "person", "customer", "customer name"] },
        { name: "company", synonyms: ["company", "company name", "organization", "organisation", "business", "business name", "account", "brand"] },
        { name: "email", synonyms: ["email", "e mail", "email address", "e mail address", "mail"] },
        { name: "phone", synonyms: ["phone", "phone number", "telephone", "tel", "mobile", "mobile number", "cell", "cell phone"] },
        { name: "status", synonyms: ["status", "stage", "lead status", "lead stage", "pipeline stage", "deal stage"] },
        { name: "next_follow_up", synonyms: ["next follow up", "follow up", "follow up date", "next follow up date", "next contact", "next contact date", "reminder", "reminder date", "next step date"] },
        { name: "notes", synonyms: ["notes", "note", "comments", "comment", "message", "description", "details"] }
      ]
    }
  };

  const normalize = (text) => String(text || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

  // ---------- Mappings ----------
  // A mapping is a list of output columns in order:
  //   { source: index in the file, or -1 for a column that isn't in the file,
  //     sourceName, output, include }

  function columnNames(rows, hasHeader) {
    const width = Math.max(0, ...rows.map((r) => r.length));
    return Array.from({ length: width }, (_, i) => {
      const name = hasHeader && rows[0] ? String(rows[0][i] ?? "").trim() : "";
      return name || `Column ${i + 1}`;
    });
  }

  const identity = (names) => names.map((name, i) => ({ source: i, sourceName: name, output: name, include: true }));

  // Puts the preset's columns first, matched to the file's columns by name.
  // Exact name matches win; then a file column that contains a synonym as whole words.
  // File columns that don't match are kept at the end, switched off.
  function applyPreset(names, presetId) {
    const preset = PRESETS[presetId];
    const normalized = names.map(normalize);
    const used = new Set();
    const matched = [];
    const missing = [];
    for (const column of preset.columns) {
      const synonyms = column.synonyms.map(normalize);
      let index = normalized.findIndex((n, i) => !used.has(i) && synonyms.includes(n));
      if (index === -1) index = normalized.findIndex((n, i) => !used.has(i) && synonyms.some((s) => ` ${n} `.includes(` ${s} `)));
      if (index === -1) { missing.push(column.name); continue; }
      used.add(index);
      matched.push({ source: index, sourceName: names[index], output: column.name, include: true });
    }
    const rest = names.map((name, i) => ({ source: i, sourceName: name, output: name, include: false })).filter((m) => !used.has(m.source));
    return { mapping: [...matched, ...rest], matched: matched.map((m) => m.output), missing };
  }

  function move(mapping, index, direction) {
    const other = index + direction;
    if (other < 0 || other >= mapping.length) return mapping;
    const next = [...mapping];
    [next[index], next[other]] = [next[other], next[index]];
    return next;
  }

  // Returns { errors: [messages], columnErrors: { index: message } }
  function check(mapping) {
    const errors = [];
    const columnErrors = {};
    const included = mapping.filter((m) => m.include);
    if (!included.length) errors.push("Switch on at least one column to export.");
    const seen = new Map();
    mapping.forEach((m, i) => {
      if (!m.include) return;
      const name = m.output.trim();
      if (!name) { columnErrors[i] = "Give this column a name."; return; }
      const key = name.toLowerCase();
      if (seen.has(key)) columnErrors[i] = `“${name}” is already used by another column.`;
      else seen.set(key, i);
    });
    if (Object.keys(columnErrors).length) errors.push("Fix the highlighted column names.");
    return { errors, columnErrors };
  }

  // Builds the output rows: a header row from the output names, then the data.
  function transform(rows, mapping, hasHeader) {
    const included = mapping.filter((m) => m.include);
    const header = included.map((m) => m.output.trim());
    const data = (hasHeader ? rows.slice(1) : rows).map((row) => included.map((m) => (m.source >= 0 ? row[m.source] ?? "" : "")));
    return [header, ...data];
  }

  return { parse, stringify, PRESETS, normalize, columnNames, identity, applyPreset, move, check, transform };
})();

if (typeof module !== "undefined") module.exports = MapperCore;
