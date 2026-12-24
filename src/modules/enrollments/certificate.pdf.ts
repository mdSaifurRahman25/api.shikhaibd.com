import PDFDocument from "pdfkit";

export interface CertificatePdfData {
  certificateCode: string;
  studentName: string;
  courseTitle: string;
  academyName: string;
  instructorName: string;
  issuedAt: Date;
}

export const generateCertificatePdfBuffer = (
  data: CertificatePdfData
): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 40,
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk as Buffer));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const w = doc.page.width;
    const h = doc.page.height;

    // Warm Cream Paper Background
    doc.rect(0, 0, w, h).fill("#F7F5F0");

    // Pure White Inner Certificate Sheet
    doc.roundedRect(28, 28, w - 56, h - 56, 12).fill("#FFFFFF");

    // Double Forest Emerald Ornamental Frame
    doc
      .lineWidth(3)
      .strokeColor("#1B6B44")
      .roundedRect(42, 42, w - 84, h - 84, 8)
      .stroke();
    doc
      .lineWidth(0.75)
      .strokeColor("#C8E2D2")
      .roundedRect(50, 50, w - 100, h - 100, 6)
      .stroke();

    // Top Academy Banner Pill
    doc
      .fillColor("#1B6B44")
      .font("Helvetica-Bold")
      .fontSize(13)
      .text(data.academyName.toUpperCase(), 0, 82, {
        align: "center",
        width: w,
      });

    // Main Certificate Heading
    doc
      .fillColor("#16181D")
      .font("Times-Bold")
      .fontSize(38)
      .text("Certificate of Completion", 0, 114, {
        align: "center",
        width: w,
      });

    // Subtle Gold/Terracotta Divider
    doc
      .moveTo(w / 2 - 70, 170)
      .lineTo(w / 2 + 70, 170)
      .lineWidth(2)
      .strokeColor("#B8581E")
      .stroke();

    doc
      .fillColor("#57534E")
      .font("Helvetica")
      .fontSize(13)
      .text("THIS IS TO PROUDLY CERTIFY THAT", 0, 192, {
        align: "center",
        width: w,
      });

    // Student Name
    doc
      .fillColor("#166534")
      .font("Times-Bold")
      .fontSize(34)
      .text(data.studentName, 60, 224, {
        align: "center",
        width: w - 120,
      });

    doc
      .fillColor("#57534E")
      .font("Helvetica")
      .fontSize(13)
      .text("has successfully completed all requirements of the course", 0, 280, {
        align: "center",
        width: w,
      });

    // Course Title
    doc
      .fillColor("#16181D")
      .font("Times-Bold")
      .fontSize(22)
      .text(data.courseTitle, 80, 310, {
        align: "center",
        width: w - 160,
      });

    const issuedStr = new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Dhaka",
    }).format(data.issuedAt);

    // Bottom Signature & Verification Row
    const footerY = h - 138;

    // Left: Date
    doc
      .fillColor("#16181D")
      .font("Helvetica-Bold")
      .fontSize(12)
      .text(issuedStr, 95, footerY, { width: 180, align: "center" });
    doc
      .moveTo(105, footerY + 20)
      .lineTo(265, footerY + 20)
      .lineWidth(1)
      .strokeColor("#D6D3D1")
      .stroke();
    doc
      .fillColor("#78716C")
      .font("Helvetica")
      .fontSize(10)
      .text("DATE OF COMPLETION", 95, footerY + 28, {
        width: 180,
        align: "center",
      });

    // Center: Verification ID
    doc
      .roundedRect(w / 2 - 95, footerY - 6, 190, 44, 8)
      .fillAndStroke("#EDF6F0", "#C8E2D2");
    doc
      .fillColor("#57534E")
      .font("Helvetica")
      .fontSize(8.5)
      .text("CERTIFICATE ID", w / 2 - 95, footerY + 2, {
        width: 190,
        align: "center",
      });
    doc
      .fillColor("#166534")
      .font("Helvetica-Bold")
      .fontSize(11.5)
      .text(data.certificateCode, w / 2 - 95, footerY + 16, {
        width: 190,
        align: "center",
      });

    // Right: Academy Instructor Signature
    doc
      .fillColor("#16181D")
      .font("Times-Italic")
      .fontSize(15)
      .text(data.instructorName, w - 275, footerY - 2, {
        width: 180,
        align: "center",
      });
    doc
      .moveTo(w - 265, footerY + 20)
      .lineTo(w - 105, footerY + 20)
      .lineWidth(1)
      .strokeColor("#D6D3D1")
      .stroke();
    doc
      .fillColor("#78716C")
      .font("Helvetica")
      .fontSize(10)
      .text(data.academyName, w - 275, footerY + 28, {
        width: 180,
        align: "center",
      });

    doc.end();
  });
