/**
 * Secure UTF-8 BOM CSV builder & RFC 4180 CSV parser for STARVNT Guest Intelligence.
 * Neutralizes spreadsheet formula injection on untrusted text cells while preserving
 * trusted numeric values and full Bengali / Hindi Unicode support.
 */

export function sanitizeCsvCell(value: unknown, options?: { numeric?: boolean }): string {
  if (value === null || value === undefined) return '';
  if (options?.numeric && typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  let str = String(value);
  // Strip NUL bytes and normalize control chars
  str = str.replace(/\0/g, '');
  // Neutralize formula-triggering prefixes even after leading whitespace/tabs
  if (/^[\t\r\n ]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSafeCsvWithBom(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(',');
  const dataLines = rows.map((row) =>
    row
      .map((cell) => sanitizeCsvCell(cell, { numeric: typeof cell === 'number' }))
      .join(','),
  );
  // Prefix UTF-8 BOM (\uFEFF) so Excel opens Bengali & Hindi scripts cleanly
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}

export function sanitizeDownloadFilename(raw: string): string {
  const cleaned = String(raw || 'starvnt-report')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return cleaned || 'starvnt-report';
}

/**
 * RFC 4180 CSV parser supporting quoted fields, embedded commas/newlines, and UTF-8 BOM.
 */
export function parseCsvText(input: string): { headers: string[]; rows: Record<string, string>[] } {
  const text = String(input || '').replace(/^\uFEFF/, '');
  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      matrix.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    matrix.push(row);
  }

  const nonEmpty = matrix.filter((r) => r.some((v) => v.length > 0));
  if (nonEmpty.length === 0) return { headers: [], rows: [] };

  const headers = nonEmpty[0].map((h) => h.trim());
  const rows = nonEmpty.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (r[idx] ?? '').trim();
    });
    return obj;
  });

  return { headers, rows };
}
