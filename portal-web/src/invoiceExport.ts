export async function exportInvoices(
  format: "pdf" | "xlsx",
  rows: (string | number)[][],
) {
  const heads = [
    "Cliente",
    "UC",
    "Referência",
    "Vencimento",
    "Valor (R$)",
    "Situação",
  ];
  let bytes: Uint8Array<ArrayBuffer>;
  if (format === "xlsx") {
    const { Workbook } = await import("exceljs");
    const book = new Workbook();
    const sheet = book.addWorksheet("Faturas", {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    sheet.addRow(heads).font = { bold: true };
    sheet.addRows(rows);
    sheet.columns.forEach((c, i) => (c.width = i === 0 ? 45 : 21));
    sheet.getColumn(5).numFmt = "#,##0.00";
    sheet.autoFilter = "A1:F1";
    bytes = new Uint8Array(await book.xlsx.writeBuffer());
  } else {
    const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
    const doc = await PDFDocument.create(),
      font = await doc.embedFont(StandardFonts.Helvetica);
    for (let offset = 0; offset < rows.length; offset += 22) {
      const page = doc.addPage([842, 595]);
      page.drawText("Faturas   /   " + (offset / 22 + 1), {
        x: 30,
        y: 550,
        size: 16,
        color: rgb(0, 0.31, 0.24),
      });
      const x = [30, 280, 400, 495, 600, 718, 821];
      [heads, ...rows.slice(offset, offset + 22)].forEach((row, i) =>
        row.forEach((v, j) => {
          let text = (
            typeof v === "number"
              ? v.toLocaleString("pt-BR", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })
              : v
          )
            .replace(/[^ -~À-ÿ–—]/g, " ")
            .slice(0, 90);
          while (font.widthOfTextAtSize(text, 10) > x[j + 1] - x[j] - 6)
            text = text.slice(0, -1);
          page.drawText(text, { x: x[j], y: 515 - i * 21, font, size: 10 });
        }),
      );
    }
    bytes = new Uint8Array(await doc.save());
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes]));
  a.download = "Faturas." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
