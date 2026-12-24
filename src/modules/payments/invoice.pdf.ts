import PDFDocument from "pdfkit";

export interface InvoicePdfData {
  invoiceNumber: string;
  transactionId: string;
  paidAt: Date;
  academyName: string;
  academyPortalUrl: string;
  academyEmail?: string;
  studentName: string;
  studentEmail: string;
  studentPhone?: string;
  itemTitle: string;
  itemSubtitle: string;
  baseAmountBDT: number;
  feeAmountBDT: number;
  totalAmountBDT: number;
  currency: string;
  gatewayLabel: string;
  statusLabel: string;
}

const formatBdt = (amount: number, currency = "BDT"): string =>
  `${currency} ${Number(amount || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatInvoiceDate = (date: Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Dhaka",
  }).format(date);

/**
 * Generates an academy-branded A4 PDF invoice receipt as a Buffer.
 * Uses built-in Helvetica fonts for zero external font dependencies in containers.
 */
export const generateInvoicePdfBuffer = (
  data: InvoicePdfData
): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      info: {
        Title: `Invoice ${data.invoiceNumber} - ${data.academyName}`,
        Author: data.academyName,
        Subject: `Payment Receipt for ${data.itemTitle}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageWidth = doc.page.width;
    const contentLeft = 48;
    const contentWidth = pageWidth - 96;

    // 1. Top Branded Header Banner
    doc.rect(0, 0, pageWidth, 128).fill("#0f172a");
    doc.rect(0, 124, pageWidth, 4).fill("#4f46e5");

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(22)
      .text(data.academyName, contentLeft, 36, { width: 320 });

    doc
      .fillColor("#94a3b8")
      .font("Helvetica")
      .fontSize(10)
      .text(data.academyPortalUrl.replace(/^https?:\/\//i, ""), contentLeft, 66);

    if (data.academyEmail) {
      doc.text(data.academyEmail, contentLeft, 82);
    }

    // Right side of header: OFFICIAL RECEIPT
    doc
      .fillColor("#22d3ee")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text("OFFICIAL PAYMENT RECEIPT", contentLeft, 38, {
        width: contentWidth,
        align: "right",
      });

    doc
      .fillColor("#ffffff")
      .font("Helvetica-Bold")
      .fontSize(13)
      .text(data.invoiceNumber, contentLeft, 56, {
        width: contentWidth,
        align: "right",
      });

    // Status pill
    doc.roundedRect(pageWidth - 178, 80, 130, 22, 11).fill("#065f46");
    doc
      .fillColor("#6ee7b7")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text(data.statusLabel.toUpperCase(), pageWidth - 178, 87, {
        width: 130,
        align: "center",
      });

    // 2. Billed To & Transaction Details (Two Columns)
    let cursorY = 156;

    doc
      .fillColor("#64748b")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text("BILLED TO", contentLeft, cursorY);

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(12)
      .text(data.studentName, contentLeft, cursorY + 16, { width: 240 });

    doc
      .fillColor("#334155")
      .font("Helvetica")
      .fontSize(10)
      .text(data.studentEmail, contentLeft, cursorY + 34, { width: 240 });

    if (data.studentPhone) {
      doc.text(`Phone: ${data.studentPhone}`, contentLeft, cursorY + 50, {
        width: 240,
      });
    }

    // Right column: Transaction metadata
    const rightColX = contentLeft + 270;
    const rightColWidth = contentWidth - 270;

    doc
      .fillColor("#64748b")
      .font("Helvetica-Bold")
      .fontSize(9)
      .text("TRANSACTION DETAILS", rightColX, cursorY);

    const metaRows: Array<[string, string]> = [
      ["Transaction ID:", data.transactionId],
      ["Payment Date:", formatInvoiceDate(data.paidAt)],
      ["Payment Gateway:", data.gatewayLabel],
      ["Currency:", data.currency],
    ];

    let metaY = cursorY + 16;
    for (const [label, value] of metaRows) {
      doc
        .fillColor("#64748b")
        .font("Helvetica")
        .fontSize(9.5)
        .text(label, rightColX, metaY, { width: 95 });
      doc
        .fillColor("#0f172a")
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .text(value, rightColX + 95, metaY, {
          width: rightColWidth - 95,
          align: "right",
        });
      metaY += 18;
    }

    // 3. Itemized Breakdown Table
    cursorY = Math.max(cursorY + 95, metaY + 24);

    // Table Header
    doc.roundedRect(contentLeft, cursorY, contentWidth, 30, 6).fill("#f1f5f9");
    doc
      .fillColor("#334155")
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text("DESCRIPTION", contentLeft + 14, cursorY + 10, { width: 340 });
    doc.text("AMOUNT", contentLeft + 360, cursorY + 10, {
      width: contentWidth - 374,
      align: "right",
    });

    cursorY += 42;

    // Row 1: Course / Plan Base Fee
    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(data.itemTitle, contentLeft + 14, cursorY, { width: 340 });

    const titleHeight = doc.heightOfString(data.itemTitle, { width: 340 });

    doc
      .fillColor("#64748b")
      .font("Helvetica")
      .fontSize(9.5)
      .text(data.itemSubtitle, contentLeft + 14, cursorY + titleHeight + 4, {
        width: 340,
      });

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(
        formatBdt(data.baseAmountBDT, data.currency),
        contentLeft + 360,
        cursorY,
        {
          width: contentWidth - 374,
          align: "right",
        }
      );

    cursorY += Math.max(46, titleHeight + 28);
    doc
      .moveTo(contentLeft, cursorY)
      .lineTo(contentLeft + contentWidth, cursorY)
      .strokeColor("#e2e8f0")
      .lineWidth(1)
      .stroke();

    // Row 2: Gateway & Processing Fee (if applicable)
    if (data.feeAmountBDT > 0) {
      cursorY += 14;
      doc
        .fillColor("#334155")
        .font("Helvetica")
        .fontSize(10)
        .text("Gateway & Processing Fee", contentLeft + 14, cursorY, {
          width: 340,
        });
      doc
        .fillColor("#334155")
        .font("Helvetica")
        .fontSize(10)
        .text(
          formatBdt(data.feeAmountBDT, data.currency),
          contentLeft + 360,
          cursorY,
          {
            width: contentWidth - 374,
            align: "right",
          }
        );

      cursorY += 26;
      doc
        .moveTo(contentLeft, cursorY)
        .lineTo(contentLeft + contentWidth, cursorY)
        .strokeColor("#e2e8f0")
        .lineWidth(1)
        .stroke();
    }

    // Total Summary Box
    cursorY += 18;
    const summaryBoxX = contentLeft + contentWidth - 240;
    doc.roundedRect(summaryBoxX, cursorY, 240, 44, 8).fill("#eef2ff");

    doc
      .fillColor("#3730a3")
      .font("Helvetica-Bold")
      .fontSize(10.5)
      .text("TOTAL PAID", summaryBoxX + 16, cursorY + 15);

    doc
      .fillColor("#1e1b4b")
      .font("Helvetica-Bold")
      .fontSize(13)
      .text(
        formatBdt(data.totalAmountBDT, data.currency),
        summaryBoxX + 100,
        cursorY + 14,
        {
          width: 124,
          align: "right",
        }
      );

    // 4. Verification Note & Footer
    cursorY += 80;
    doc
      .roundedRect(contentLeft, cursorY, contentWidth, 58, 8)
      .fillAndStroke("#f8fafc", "#e2e8f0");

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text("Server-Verified Enrollment Receipt", contentLeft + 16, cursorY + 14);

    doc
      .fillColor("#475569")
      .font("Helvetica")
      .fontSize(9)
      .text(
        `This payment was verified server-to-server via ${data.gatewayLabel}. Your course access is active immediately on ${data.academyPortalUrl}.`,
        contentLeft + 16,
        cursorY + 30,
        { width: contentWidth - 32 }
      );

    // Bottom footer
    const footerY = doc.page.height - 64;
    doc
      .moveTo(contentLeft, footerY - 12)
      .lineTo(contentLeft + contentWidth, footerY - 12)
      .strokeColor("#e2e8f0")
      .lineWidth(1)
      .stroke();

    doc
      .fillColor("#94a3b8")
      .font("Helvetica")
      .fontSize(8.5)
      .text(
        `Thank you for learning with ${data.academyName}. This is a computer-generated receipt and requires no physical signature.`,
        contentLeft,
        footerY,
        { width: contentWidth, align: "center" }
      );

    doc.end();
  });
