import Papa from "papaparse";

/** What the upload boxes accept. PDFs are not accepted: a PDF has no reliable columns, and a misread phone number means calling the wrong person. */
export const UPLOAD_ACCEPT = ".csv,.xlsx,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const cellText = (v: unknown): string => {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") return Number.isInteger(v) ? v.toFixed(0) : String(v); // phone numbers stored as numbers must not become 9.8e9
  return String(v).trim();
};

/** Turns an uploaded CSV, text or Excel (.xlsx) file into CSV text the lead importer already understands. Reads the first sheet. */
export async function fileToCsv(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    const rows = (await readSheet(file)) as unknown[][];
    return Papa.unparse(rows.map((r) => r.map(cellText)));
  }
  if (name.endsWith(".xls")) throw new Error("This is an older Excel (.xls) file. Open it in Excel and choose Save As, then Excel Workbook (.xlsx) or CSV, and upload that.");
  if (name.endsWith(".pdf")) throw new Error("PDF files cannot be imported safely, because a PDF has no reliable columns and a wrong phone number would call the wrong person. Export your list from Excel or Google Sheets as .xlsx or CSV instead.");
  if (name.endsWith(".csv") || name.endsWith(".txt") || file.type.startsWith("text/")) return file.text();
  throw new Error("Upload a CSV or an Excel (.xlsx) file.");
}
