export interface PdfSummaryItem {
  label: string;
  value: string;
}

export interface PdfTableColumn {
  header: string;
  widthWeight?: number;
  align?: 'left' | 'center' | 'right';
}

export interface PdfTableSection {
  title: string;
  columns: PdfTableColumn[];
  rows: (string | number)[][];
  footerRow?: (string | number)[];
}

export interface ExportPdfOptions {
  filename: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  metadataLines?: string[];
  summaryItems?: PdfSummaryItem[];
  sections: PdfTableSection[];
  signatures?: {
    leftLabel?: string;
    leftRole?: string;
    rightLabel?: string;
    rightRole?: string;
  };
  footerNote?: string;
}

function sanitizePdfText(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/₱/g, 'PHP ')
    .replace(/[•·]/g, '-')
    .replace(/[—–]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
}

function escapePdfLiteral(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizePdfText(text);
  if (!clean) return [''];
  if (clean.length <= maxChars) return [clean];

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

export function exportToPdf(options: ExportPdfOptions): void {
  const pageWidth = 595.28; // A4 width in pt
  const pageHeight = 841.89; // A4 height in pt
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;
  const topY = pageHeight - 42;
  const bottomLimitY = 58;

  const pages: string[][] = [[]];
  let currentPageIdx = 0;
  let cursorY = topY;

  const emit = (cmd: string) => {
    pages[currentPageIdx].push(cmd);
  };

  const ensureSpace = (neededHeight: number) => {
    if (cursorY - neededHeight < bottomLimitY) {
      pages.push([]);
      currentPageIdx = pages.length - 1;
      cursorY = topY;
      return true;
    }
    return false;
  };

  const drawText = (
    text: string | number,
    x: number,
    y: number,
    fontSize = 9,
    bold = false,
    color: [number, number, number] = [0.1, 0.14, 0.2],
    align: 'left' | 'center' | 'right' = 'left',
    boxWidth = 0
  ) => {
    const clean = sanitizePdfText(text);
    if (!clean) return;
    const approxWidth = clean.length * fontSize * 0.51;
    let drawX = x;
    if (align === 'center' && boxWidth > 0) {
      drawX = x + Math.max(0, (boxWidth - approxWidth) / 2);
    } else if (align === 'right' && boxWidth > 0) {
      drawX = x + Math.max(0, boxWidth - approxWidth);
    }

    const fontRef = bold ? '/F2' : '/F1';
    emit(
      `BT ${color[0].toFixed(2)} ${color[1].toFixed(2)} ${color[2].toFixed(2)} rg ${fontRef} ${fontSize} Tf ${drawX.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfLiteral(clean)}) Tj ET`
    );
  };

  const drawRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fill?: [number, number, number],
    stroke?: [number, number, number],
    lineWidth = 0.6
  ) => {
    emit('q');
    emit(`${lineWidth.toFixed(2)} w`);
    if (fill) {
      emit(`${fill[0].toFixed(2)} ${fill[1].toFixed(2)} ${fill[2].toFixed(2)} rg`);
    }
    if (stroke) {
      emit(`${stroke[0].toFixed(2)} ${stroke[1].toFixed(2)} ${stroke[2].toFixed(2)} RG`);
    }
    const op = fill && stroke ? 'B' : fill ? 'f' : 'S';
    emit(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${op}`);
    emit('Q');
  };

  const drawLine = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    stroke: [number, number, number] = [0.75, 0.78, 0.82],
    lineWidth = 0.6
  ) => {
    emit('q');
    emit(`${lineWidth.toFixed(2)} w`);
    emit(`${stroke[0].toFixed(2)} ${stroke[1].toFixed(2)} ${stroke[2].toFixed(2)} RG`);
    emit(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
    emit('Q');
  };

  // --- 1. Letterhead Header ---
  drawText('POULTRYLINK AGRICULTURAL MARKETPLACE', marginX, cursorY, 8, true, [0.35, 0.4, 0.45]);
  if (options.badgeText) {
    const badgeW = 135;
    const badgeH = 18;
    const badgeX = marginX + contentWidth - badgeW;
    drawRect(badgeX, cursorY - 6, badgeW, badgeH, [0.96, 0.97, 0.98], [0.12, 0.16, 0.22], 1);
    drawText(options.badgeText.toUpperCase(), badgeX, cursorY, 7.5, true, [0.1, 0.14, 0.2], 'center', badgeW);
  }
  cursorY -= 15;

  drawText(options.title.toUpperCase(), marginX, cursorY, 13, true, [0.06, 0.09, 0.14]);
  const now = new Date();
  const dateStr = `Date: ${now.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })} ${now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
  drawText(dateStr, marginX, cursorY, 8, false, [0.38, 0.42, 0.48], 'right', contentWidth);
  cursorY -= 12;

  if (options.subtitle) {
    drawText(options.subtitle, marginX, cursorY, 8.5, false, [0.35, 0.4, 0.45]);
    cursorY -= 11;
  }

  if (options.metadataLines && options.metadataLines.length > 0) {
    for (const line of options.metadataLines) {
      drawText(line, marginX, cursorY, 8.5, false, [0.25, 0.3, 0.36]);
      cursorY -= 11;
    }
  }

  cursorY -= 4;
  drawLine(marginX, cursorY, marginX + contentWidth, cursorY, [0.1, 0.14, 0.2], 1.4);
  cursorY -= 16;

  // --- 2. Summary Grid ---
  if (options.summaryItems && options.summaryItems.length > 0) {
    const items = options.summaryItems;
    const cols = 2;
    const cellW = contentWidth / cols;
    const rowH = 22;
    const totalRows = Math.ceil(items.length / cols);

    ensureSpace(totalRows * rowH + 24);
    drawText('SUMMARY METRICS', marginX, cursorY, 9, true, [0.1, 0.14, 0.2]);
    cursorY -= 6;

    for (let r = 0; r < totalRows; r++) {
      const rowTop = cursorY;
      const rowBottom = rowTop - rowH;
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        const cellX = marginX + c * cellW;
        drawRect(cellX, rowBottom, cellW, rowH, [0.98, 0.98, 0.99], [0.75, 0.78, 0.82], 0.5);
        if (idx < items.length) {
          const item = items[idx];
          drawText(`${item.label}:`, cellX + 8, rowBottom + 7, 8, true, [0.35, 0.4, 0.46]);
          drawText(item.value, cellX + 8, rowBottom + 7, 8.5, true, [0.08, 0.12, 0.18], 'right', cellW - 16);
        }
      }
      cursorY -= rowH;
    }
    cursorY -= 16;
  }

  // --- 3. Table Sections ---
  for (const section of options.sections) {
    ensureSpace(50);

    drawText(section.title.toUpperCase(), marginX, cursorY, 9, true, [0.1, 0.14, 0.2]);
    cursorY -= 4;
    drawLine(marginX, cursorY, marginX + contentWidth, cursorY, [0.55, 0.6, 0.66], 0.7);
    cursorY -= 4;

    const totalWeight = section.columns.reduce((sum, col) => sum + (col.widthWeight || 1), 0);
    const colWidths = section.columns.map((col) => ((col.widthWeight || 1) / totalWeight) * contentWidth);

    const drawTableHeader = () => {
      const headerH = 20;
      const bottomY = cursorY - headerH;
      let colX = marginX;
      for (let i = 0; i < section.columns.length; i++) {
        const col = section.columns[i];
        const w = colWidths[i];
        drawRect(colX, bottomY, w, headerH, [0.93, 0.95, 0.97], [0.68, 0.72, 0.78], 0.5);
        drawText(
          col.header,
          colX + 6,
          bottomY + 6.5,
          8,
          true,
          [0.12, 0.16, 0.22],
          col.align || 'left',
          w - 12
        );
        colX += w;
      }
      cursorY -= headerH;
    };

    drawTableHeader();

    if (section.rows.length === 0) {
      const emptyH = 22;
      if (ensureSpace(emptyH)) drawTableHeader();
      drawRect(marginX, cursorY - emptyH, contentWidth, emptyH, undefined, [0.78, 0.81, 0.85], 0.5);
      drawText('No records available.', marginX, cursorY - 14, 8, false, [0.45, 0.5, 0.56], 'center', contentWidth);
      cursorY -= emptyH;
    } else {
      for (let rIdx = 0; rIdx < section.rows.length; rIdx++) {
        const row = section.rows[rIdx];
        const wrappedCells = row.map((cell, cIdx) => {
          const maxChars = Math.max(8, Math.floor((colWidths[cIdx] - 12) / 4.4));
          return wrapText(String(cell ?? ''), maxChars);
        });
        const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
        const rowH = Math.max(18, maxLines * 10 + 7);

        if (ensureSpace(rowH)) {
          drawTableHeader();
        }

        const bottomY = cursorY - rowH;
        const rowFill: [number, number, number] | undefined = rIdx % 2 === 1 ? [0.99, 0.99, 1.0] : undefined;
        let colX = marginX;

        for (let cIdx = 0; cIdx < section.columns.length; cIdx++) {
          const col = section.columns[cIdx];
          const w = colWidths[cIdx];
          drawRect(colX, bottomY, w, rowH, rowFill, [0.8, 0.83, 0.87], 0.45);
          const lines = wrappedCells[cIdx] || [''];
          for (let lIdx = 0; lIdx < lines.length; lIdx++) {
            const lineY = cursorY - 11 - lIdx * 10;
            drawText(
              lines[lIdx],
              colX + 6,
              lineY,
              7.8,
              false,
              [0.14, 0.18, 0.24],
              col.align || 'left',
              w - 12
            );
          }
          colX += w;
        }
        cursorY -= rowH;
      }
    }

    if (section.footerRow && section.footerRow.length > 0) {
      const footerH = 20;
      if (ensureSpace(footerH)) drawTableHeader();
      const bottomY = cursorY - footerH;
      let colX = marginX;
      for (let cIdx = 0; cIdx < section.columns.length; cIdx++) {
        const col = section.columns[cIdx];
        const w = colWidths[cIdx];
        drawRect(colX, bottomY, w, footerH, [0.95, 0.96, 0.98], [0.4, 0.45, 0.52], 0.6);
        drawText(
          String(section.footerRow[cIdx] ?? ''),
          colX + 6,
          bottomY + 6.5,
          8,
          true,
          [0.08, 0.12, 0.18],
          col.align || 'left',
          w - 12
        );
        colX += w;
      }
      cursorY -= footerH;
    }

    cursorY -= 16;
  }

  // --- 4. Signature Block ---
  if (options.signatures) {
    ensureSpace(65);
    cursorY -= 12;
    drawLine(marginX, cursorY, marginX + contentWidth, cursorY, [0.82, 0.85, 0.88], 0.5);
    cursorY -= 14;

    const leftLabel = options.signatures.leftLabel || 'Prepared By:';
    const leftRole = options.signatures.leftRole || 'Authorized Representative';
    const rightLabel = options.signatures.rightLabel || 'Verified / Noted By:';
    const rightRole = options.signatures.rightRole || 'Operations Head';

    drawText(leftLabel, marginX, cursorY, 8, true, [0.25, 0.3, 0.36]);
    drawText(rightLabel, marginX + contentWidth - 180, cursorY, 8, true, [0.25, 0.3, 0.36]);
    cursorY -= 26;

    drawLine(marginX, cursorY, marginX + 170, cursorY, [0.35, 0.4, 0.46], 0.7);
    drawLine(marginX + contentWidth - 180, cursorY, marginX + contentWidth, cursorY, [0.35, 0.4, 0.46], 0.7);
    cursorY -= 11;

    drawText(leftRole, marginX, cursorY, 8, false, [0.35, 0.4, 0.46]);
    drawText(rightRole, marginX + contentWidth - 180, cursorY, 8, false, [0.35, 0.4, 0.46]);
  }

  // --- 5. Page Footers ---
  const totalPages = pages.length;
  for (let p = 0; p < totalPages; p++) {
    currentPageIdx = p;
    drawLine(marginX, 38, marginX + contentWidth, 38, [0.85, 0.87, 0.9], 0.5);
    drawText(
      options.footerNote || 'PoultryLink Agricultural Marketplace - Official Generated PDF Document',
      marginX,
      26,
      7.5,
      false,
      [0.48, 0.52, 0.58]
    );
    drawText(
      `Page ${p + 1} of ${totalPages}`,
      marginX,
      26,
      7.5,
      false,
      [0.48, 0.52, 0.58],
      'right',
      contentWidth
    );
  }

  // --- 6. Assemble Native PDF 1.4 Binary ---
  const objects: string[] = [];
  const addObj = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pagesRootPlaceholderIndex = objects.length;
  addObj(''); // Placeholder for /Pages object
  const pagesRootId = pagesRootPlaceholderIndex + 1;

  const pageObjIds: number[] = [];

  for (const pageCmds of pages) {
    const streamContent = pageCmds.join('\n');
    const streamId = addObj(`<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesRootId} 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${streamId} 0 R >>`
    );
    pageObjIds.push(pageId);
  }

  const kidsArray = pageObjIds.map((id) => `${id} 0 R`).join(' ');
  objects[pagesRootPlaceholderIndex] = `<< /Type /Pages /Kids [${kidsArray}] /Count ${pageObjIds.length} >>`;

  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesRootId} 0 R >>`);

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const blob = new Blob([pdf], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
