/**
 * Quote a CSV cell and neutralize spreadsheet formula injection in text values.
 * Numeric values remain numeric; suspicious text is prefixed with an apostrophe.
 */
export function quoteCsvCell(value) {
  const text = String(value ?? "");
  const formulaLike = typeof value === "string"
    && (/^[\u0000-\u0020]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text));
  const safeText = formulaLike ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}
