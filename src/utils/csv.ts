/**
 * Neutralizes spreadsheet formula injection (CSV / Excel / LibreOffice)
 * by prefixing cells beginning with =, +, -, @, tab, or CR (even after leading spaces),
 * then applies RFC 4180 CSV quoting.
 */
export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const formulaUnsafe = /^[\s]*[=+\-@\t\r]/;
  const neutralized = formulaUnsafe.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildSafeCsvContent(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): string {
  const lines = [
    headers.map((h) => escapeCsvCell(h)).join(','),
    ...rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')),
  ];
  return '\uFEFF' + lines.join('\n');
}
