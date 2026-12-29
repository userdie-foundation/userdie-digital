/** Quote a CSV cell and neutralize formula-like user text for spreadsheet imports. */
export function quoteCsvCell(value) {
  const text = String(value ?? "");
  const safe = typeof value === "string" && /^[\\s\\u0000-\\u001F]*[=+\\-@]/u.test(text)
    ? "'" + text
    : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}
