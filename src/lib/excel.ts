import ExcelJS from 'exceljs';

/** Sarlavhalari tanlangan tilda bo'lgan .xlsx faylni yuklab beradi. */
export async function downloadExcel(
  fileName: string,
  sheetName: string,
  headers: string[],
  rows: (string | number | null)[][],
) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName.slice(0, 31));
  ws.addRow(headers);
  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
  rows.forEach((r) => ws.addRow(r));
  ws.columns.forEach((col, i) => {
    const len = Math.max(headers[i]?.length ?? 10, ...rows.map((r) => String(r[i] ?? '').length));
    col.width = Math.min(Math.max(len + 2, 10), 50);
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(a.href);
}
