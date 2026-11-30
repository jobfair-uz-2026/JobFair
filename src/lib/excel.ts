import ExcelJS from 'exceljs';

export interface Sheet { name: string; headers: string[]; rows: (string | number | null)[][] }

function addSheet(wb: ExcelJS.Workbook, s: Sheet) {
  const ws = wb.addWorksheet(s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet');
  ws.addRow(s.headers);
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
  s.rows.forEach((r) => ws.addRow(r));
  ws.columns.forEach((col, i) => {
    const len = Math.max(s.headers[i]?.length ?? 10, ...s.rows.map((r) => String(r[i] ?? '').length));
    col.width = Math.min(Math.max(len + 2, 10), 50);
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

/** Bir yoki bir nechta varaqli .xlsx faylni yuklab beradi. Sarlavhalar tanlangan tilda. */
export async function downloadWorkbook(fileName: string, sheets: Sheet[]) {
  const wb = new ExcelJS.Workbook();
  sheets.forEach((s) => addSheet(wb, s));
  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }), fileName);
}

export async function downloadExcel(
  fileName: string, sheetName: string, headers: string[], rows: (string | number | null)[][],
) {
  await downloadWorkbook(fileName, [{ name: sheetName, headers, rows }]);
}

export function downloadBlob(blob: Blob, fileName: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const today = () => new Date().toISOString().slice(0, 10);
