/**
 * Quote a CSV cell and neutralize spreadsheet formula injection in text values.
 * Numeric values remain numeric; suspicious text is prefixed with an apostrophe.
 */
export function quoteCsvCell(value) {
  const text = String(value ?? "");
  const formulaLike = typeof value === "string"
    && /^[\s\u0000-\u001F]*[=+\-@]/u.test(text);
  const safeText = formulaLike ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}
