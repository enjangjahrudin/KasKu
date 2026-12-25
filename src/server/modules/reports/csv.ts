function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function toCsvBuffer(headers: string[], rows: unknown[][]): Buffer {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  // UTF-8 BOM agar Excel di Windows membaca karakter Indonesia dengan benar
  return Buffer.from("\uFEFF" + lines.join("\r\n"), "utf8");
}
