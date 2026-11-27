// Page behavior: loading a file, the mapping table, the preview, and export.
// The rules live in core.js.
(() => {
  "use strict";

  const MAX_BYTES = 10 * 1024 * 1024;
  const PREVIEW_ROWS = 20;
  const SAMPLE_FILE = "sample-data/contact-form-export.csv";
  const M = MapperCore;
  const $ = (id) => document.getElementById(id);

  let file = null;     // { name, rows, delimiter }
  let names = [];      // source column names
  let mapping = [];

  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const plural = (n, word) => `${n.toLocaleString("en-US")} ${n === 1 ? word : `${word}s`}`;
  const hasHeader = () => $("has-header").checked;
  const DELIMITER_NAMES = { ",": "comma", ";": "semicolon", "\t": "tab" };

  // ---------- Loading ----------

  function load(text, name) {
    $("file-error").textContent = "";
    const parsed = M.parse(text);
    if (!parsed.rows.length) {
      $("file-error").textContent = "This file is empty. Choose a CSV file with at least one row.";
      return;
    }
    file = { name, ...parsed };
    names = M.columnNames(file.rows, hasHeader());
    mapping = M.identity(names);
    $("preset").value = "";
    $("preset-report").textContent = "";
    const dataRows = file.rows.length - (hasHeader() ? 1 : 0);
    $("file-info").innerHTML = `${esc(name)} <span>· ${plural(dataRows, "row")} · ${plural(names.length, "column")} · ${DELIMITER_NAMES[file.delimiter]} separated</span>`;
    $("file-info").hidden = false;
    $("map-panel").hidden = false;
    $("preview-panel").hidden = false;
    render();
    $("step-map").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function readFile(picked) {
    if (!picked) return;
    if (picked.size > MAX_BYTES) {
      $("file-error").textContent = `“${picked.name}” is ${(picked.size / 1024 / 1024).toFixed(1)} MB. The limit is 10 MB.`;
      return;
    }
    const reader = new FileReader();
    reader.onload = () => load(String(reader.result), picked.name);
    reader.onerror = () => { $("file-error").textContent = "This file could not be read. Try saving it again as CSV (UTF-8)."; };
    reader.readAsText(picked);
  }

  async function loadSample() {
    try {
      const response = await fetch(SAMPLE_FILE, { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      load(await response.text(), "contact-form-export.csv");
    } catch {
      $("file-error").textContent = "The sample can't be loaded when the page is opened straight from disk. Choose it yourself: sample-data/contact-form-export.csv";
    }
  }

  // ---------- Rendering ----------

  function sampleValue(source) {
    if (source < 0) return "";
    const row = file.rows[hasHeader() ? 1 : 0];
    return row ? String(row[source] ?? "") : "";
  }

  function render() {
    const { errors, columnErrors } = M.check(mapping);
    $("mapping-rows").innerHTML = mapping.map((m, i) => {
      const example = sampleValue(m.source);
      return `
      <tr class="${m.include ? "" : "is-off"}">
        <td><input type="checkbox" data-include="${i}" ${m.include ? "checked" : ""} aria-label="Export ${esc(m.sourceName)}"></td>
        <th scope="row"><span class="source-name">${esc(m.sourceName)}</span>${example ? `<span class="example">e.g. ${esc(example.length > 40 ? `${example.slice(0, 40)}…` : example)}</span>` : ""}</th>
        <td>
          <input data-output="${i}" value="${esc(m.output)}" maxlength="80" aria-label="New name for ${esc(m.sourceName)}" ${m.include ? "" : "disabled"} aria-invalid="${columnErrors[i] ? "true" : "false"}">
          ${columnErrors[i] ? `<span class="error">${esc(columnErrors[i])}</span>` : ""}
        </td>
        <td class="order">
          <button type="button" class="icon-button" data-move="-1" data-index="${i}" ${i === 0 ? "disabled" : ""} aria-label="Move ${esc(m.output || m.sourceName)} up">↑</button>
          <button type="button" class="icon-button" data-move="1" data-index="${i}" ${i === mapping.length - 1 ? "disabled" : ""} aria-label="Move ${esc(m.output || m.sourceName)} down">↓</button>
        </td>
      </tr>`;
    }).join("");
    $("mapping-error").textContent = errors.join(" ");
    $("export-button").disabled = errors.length > 0;
    renderPreview(errors.length === 0);
  }

  function renderPreview(ok) {
    if (!ok) {
      $("preview-table").innerHTML = "";
      $("preview-note").textContent = "Fix the mapping above to see the preview.";
      return;
    }
    const out = M.transform(file.rows, mapping, hasHeader());
    const [header, ...data] = out;
    $("preview-table").innerHTML = `
      <thead><tr>${header.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead>
      <tbody>${data.slice(0, PREVIEW_ROWS).map((row) => `<tr>${row.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
    $("preview-note").textContent = data.length > PREVIEW_ROWS
      ? `Showing the first ${PREVIEW_ROWS} of ${data.length.toLocaleString("en-US")} rows. Export includes every row.`
      : `${plural(data.length, "row")} and ${plural(header.length, "column")} will be exported, comma separated.`;
  }

  // ---------- Events ----------

  $("mapping-rows").addEventListener("change", (event) => {
    const box = event.target.closest("[data-include]");
    if (!box) return;
    const i = Number(box.dataset.include);
    mapping = mapping.map((m, j) => (j === i ? { ...m, include: box.checked } : m));
    render();
    $("mapping-rows").querySelector(`[data-include="${i}"]`).focus();
  });

  $("mapping-rows").addEventListener("input", (event) => {
    const input = event.target.closest("[data-output]");
    if (!input) return;
    const i = Number(input.dataset.output);
    mapping = mapping.map((m, j) => (j === i ? { ...m, output: input.value } : m));
    const { errors, columnErrors } = M.check(mapping);
    // Update messages and the preview without rebuilding the input being typed in.
    for (const other of $("mapping-rows").querySelectorAll("[data-output]")) {
      const k = Number(other.dataset.output);
      other.setAttribute("aria-invalid", String(Boolean(columnErrors[k])));
      const cell = other.parentElement;
      let note = cell.querySelector(".error");
      if (columnErrors[k] && !note) { note = document.createElement("span"); note.className = "error"; cell.append(note); }
      if (note) { if (columnErrors[k]) note.textContent = columnErrors[k]; else note.remove(); }
    }
    $("mapping-error").textContent = errors.join(" ");
    $("export-button").disabled = errors.length > 0;
    renderPreview(errors.length === 0);
  });

  $("mapping-rows").addEventListener("click", (event) => {
    const button = event.target.closest("[data-move]");
    if (!button) return;
    const i = Number(button.dataset.index);
    const direction = Number(button.dataset.move);
    mapping = M.move(mapping, i, direction);
    render();
    const again = $("mapping-rows").querySelector(`[data-move="${direction}"][data-index="${i + direction}"]`);
    if (again && !again.disabled) again.focus();
  });

  $("has-header").addEventListener("change", () => {
    if (!file) return;
    names = M.columnNames(file.rows, hasHeader());
    mapping = M.identity(names);
    $("preset").value = "";
    $("preset-report").textContent = "Column list reset.";
    render();
  });

  $("apply-preset").addEventListener("click", () => {
    if (!file) return;
    const id = $("preset").value;
    if (!id) {
      mapping = M.identity(names);
      $("preset-report").textContent = "Columns reset to match your file.";
      return render();
    }
    const result = M.applyPreset(names, id);
    mapping = result.mapping;
    const preset = M.PRESETS[id];
    const off = mapping.filter((m) => !m.include).length;
    $("preset-report").textContent = `${preset.label}: matched ${result.matched.length} of ${preset.columns.length} columns`
      + (result.missing.length ? `. Not found in your file: ${result.missing.join(", ")}` : "")
      + (off ? `. ${plural(off, "other column")} switched off; tick them to keep them.` : ".")
      + ` ${preset.note}`;
    render();
  });

  $("export-button").addEventListener("click", () => {
    const out = M.transform(file.rows, mapping, hasHeader());
    const blob = new Blob([M.stringify(out)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${file.name.replace(/\.(csv|txt|tsv)$/i, "")}-mapped.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $("preview-note").textContent = `Exported ${plural(out.length - 1, "row")} as ${link.download}.`;
  });

  $("choose-button").addEventListener("click", () => $("file-input").click());
  $("file-input").addEventListener("change", (event) => { readFile(event.target.files[0]); event.target.value = ""; });
  $("sample-button").addEventListener("click", loadSample);

  const zone = $("drop-zone");
  zone.addEventListener("dragover", (event) => { event.preventDefault(); zone.classList.add("is-over"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("is-over"));
  zone.addEventListener("drop", (event) => {
    event.preventDefault();
    zone.classList.remove("is-over");
    readFile(event.dataTransfer.files[0]);
  });
})();
