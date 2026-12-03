/**
 * Report generation for the admin Reports screen: shared column headers, row shaping, CSV
 * serialisation and real PDF output (jsPDF + autoTable).
 *
 * Kept out of the route component so the same rows feed the on-screen preview, the CSV and
 * the PDF — three outputs that must not drift apart.
 */
import { format } from "date-fns";
import { fmtDuration } from "@/lib/ovms/format";
import type { Visitor } from "@/lib/ovms/types";

// Column titles, in order, for the preview table, the CSV header row and the PDF header.
// One array feeds all three so they can never disagree.
export const reportHeaders = [
  "Record ID",
  "Visitor",
  "Purpose",
  "Host",
  "Time-in",
  "Time-out",
  "Duration",
];

/**
 * Turns visitors into the report's string matrix. Timestamps are rendered as
 * yyyy-MM-dd HH:mm:ss (unambiguous and sortable) and an open visit reads "Still inside"
 * rather than an empty cell.
 */
export function reportRows(visitors: Visitor[]) {
  return visitors.map((v) => [
    v.id,
    v.fullName,
    v.purpose,
    v.host,
    format(new Date(v.timeIn), "yyyy-MM-dd HH:mm:ss"),
    v.timeOut ? format(new Date(v.timeOut), "yyyy-MM-dd HH:mm:ss") : "Still inside",
    fmtDuration(v.timeIn, v.timeOut),
  ]);
}

/**
 * Serialises visitors to CSV text.
 *
 * Three details worth keeping: a UTF-8 BOM so Excel opens accented names correctly; every
 * field quoted with embedded quotes doubled, so commas and newlines inside a value cannot
 * break the columns; and any value beginning with = + @ or - is prefixed with an apostrophe
 * so a spreadsheet treats it as text — the standard defence against CSV formula injection,
 * where a visitor "name" like =HYPERLINK(...) would otherwise execute on open.
 */
export function createCsv(visitors: Visitor[]) {
  const quote = (value: string) =>
    `"${(/^[=+@-]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
  return (
    "\uFEFF" +
    [reportHeaders, ...reportRows(visitors)].map((row) => row.map(quote).join(",")).join("\r\n")
  );
}

// Triggers a browser download for an in-memory blob. The object URL is revoked shortly
// after the click so memory is not retained for the life of the page.
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Renders the report as a real PDF and returns it as a blob.
 *
 * jsPDF and autoTable are imported dynamically so ~800 kB of PDF code stays out of the main
 * bundle and only loads when someone actually exports. The header prints the resolved
 * timezone, because timestamps are localised and a shared report should say which zone its
 * times are in.
 */
export async function createPdf(visitors: Visitor[], label: string): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(17);
  doc.text("Administrative Services Office", 14, 16);
  doc.setFontSize(11);
  doc.text(label.replace(/–/g, "-"), 14, 24);
  doc.setFontSize(9);
  doc.text(
    `${visitors.length} visits | Times in ${Intl.DateTimeFormat().resolvedOptions().timeZone}`,
    14,
    31,
  );
  autoTable(doc, {
    startY: 37,
    head: [reportHeaders],
    body: reportRows(visitors),
    styles: { fontSize: 8, cellPadding: 3 },
    theme: "grid",
    didDrawPage: () => {
      doc.setFontSize(8);
      doc.text(`Visitor report | Page ${doc.getNumberOfPages()}`, 14, 200);
    },
  });
  return doc.output("blob");
}
