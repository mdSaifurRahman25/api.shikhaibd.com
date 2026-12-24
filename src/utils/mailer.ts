import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env.js";
import { AppError } from "./AppError.js";
import { decryptSecret } from "./crypto.js";
import type { ICustomSmtpConfig } from "../modules/users/user.model.js";

export interface EmailBrandContext {
  brandName?: string;
  replyTo?: string;
  customSmtp?: ICustomSmtpConfig;
}

let cachedCentralTransporter: Transporter | null = null;

const getCentralTransporter = (): Transporter => {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    throw new AppError(
      "Email service is temporarily unavailable. Please try again later.",
      503
    );
  }

  if (!cachedCentralTransporter) {
    cachedCentralTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE || env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
  }

  return cachedCentralTransporter;
};

const extractEmailAddress = (raw: string): string => {
  const match = raw.match(/<([^>]+)>/);
  return match ? match[1].trim() : raw.trim();
};

const escapeHtml = (input: string): string =>
  input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
  brand?: EmailBrandContext;
  attachments?: EmailAttachment[];
}

export const sendEmail = async (options: SendMailOptions): Promise<void> => {
  const brandName = options.brand?.brandName?.trim() || "ShikhaiBD";
  const custom = options.brand?.customSmtp;
  const useCustomSmtp = Boolean(
    custom?.enabled && custom.host && custom.user && custom.passEncrypted
  );

  let transporter: Transporter;
  let from: string;

  if (useCustomSmtp && custom?.host && custom.user && custom.passEncrypted) {
    const decryptedPass = decryptSecret(custom.passEncrypted);
    const port = Number(custom.port) || 587;
    transporter = nodemailer.createTransport({
      host: custom.host,
      port,
      secure: Boolean(custom.secure) || port === 465,
      auth: {
        user: custom.user,
        pass: decryptedPass,
      },
    });
    const senderName = custom.fromName?.trim() || brandName;
    const senderAddr = custom.fromEmail?.trim() || custom.user;
    from = `"${senderName.replace(/"/g, "")}" <${senderAddr}>`;
  } else {
    transporter = getCentralTransporter();
    const centralAddr = extractEmailAddress(env.SMTP_FROM || env.SMTP_USER);
    from = `"${brandName.replace(/"/g, "")}" <${centralAddr}>`;
  }

  try {
    await transporter.sendMail({
      from,
      replyTo: options.brand?.replyTo || undefined,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
      attachments: options.attachments,
    });
  } catch (error) {
    console.error("[Mailer Error]:", error);
    throw new AppError(
      "Could not send verification email. Please verify email settings or try again.",
      502
    );
  }
};

export const sendVerificationOtpEmail = async (
  to: string,
  name: string,
  otp: string,
  brand?: EmailBrandContext
): Promise<void> => {
  const isTenantBrand = Boolean(brand?.brandName?.trim());
  const displayBrand = brand?.brandName?.trim() || "ShikhaiBD";
  const safeName = escapeHtml(name);
  const safeBrand = escapeHtml(displayBrand);

  const headerHtml = isTenantBrand
    ? `<h2 style="margin: 0 0 8px; font-size: 22px; color: #ffffff;">${safeBrand}</h2>`
    : `<h2 style="margin: 0 0 8px; font-size: 22px; color: #ffffff;">Shikhai<span style="color: #16B8D4;">BD</span></h2>`;

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #05050a; color: #ffffff; border-radius: 16px; padding: 32px; border: 1px solid #1e293b;">
      ${headerHtml}
      <p style="margin: 0 0 20px; font-size: 13px; color: #94a3b8;">Verify your email address</p>
      <p style="font-size: 14px; line-height: 1.6; color: #e2e8f0;">
        Assalamu Alaikum <strong>${safeName}</strong>,<br/>
        Use the 6-digit verification code below to activate your ${safeBrand} account:
      </p>
      <div style="margin: 24px 0; text-align: center; background: #0f172a; border: 1px solid #4f46e5; border-radius: 12px; padding: 18px;">
        <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #22d3ee;">${otp}</span>
      </div>
      <p style="font-size: 12px; color: #94a3b8; line-height: 1.5;">
        This code expires in <strong>15 minutes</strong>. If you did not create a ${safeBrand} account, you can safely ignore this email.
      </p>
    </div>
  `;

  await sendEmail({
    to,
    subject: `${otp} is your ${displayBrand} verification code`,
    text: `Assalamu Alaikum ${name}, your ${displayBrand} email verification code is: ${otp}. It expires in 15 minutes.`,
    html,
    brand,
  });
};

export const sendPasswordResetOtpEmail = async (
  to: string,
  name: string,
  otp: string,
  brand?: EmailBrandContext
): Promise<void> => {
  const isTenantBrand = Boolean(brand?.brandName?.trim());
  const displayBrand = brand?.brandName?.trim() || "ShikhaiBD";
  const safeName = escapeHtml(name);
  const safeBrand = escapeHtml(displayBrand);

  const headerHtml = isTenantBrand
    ? `<h2 style="margin: 0 0 8px; font-size: 22px; color: #ffffff;">${safeBrand}</h2>`
    : `<h2 style="margin: 0 0 8px; font-size: 22px; color: #ffffff;">Shikhai<span style="color: #16B8D4;">BD</span></h2>`;

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #05050a; color: #ffffff; border-radius: 16px; padding: 32px; border: 1px solid #1e293b;">
      ${headerHtml}
      <p style="margin: 0 0 20px; font-size: 13px; color: #94a3b8;">Password Reset Request</p>
      <p style="font-size: 14px; line-height: 1.6; color: #e2e8f0;">
        Hi <strong>${safeName}</strong>,<br/>
        Use the 6-digit OTP below to reset your ${safeBrand} password:
      </p>
      <div style="margin: 24px 0; text-align: center; background: #0f172a; border: 1px solid #4f46e5; border-radius: 12px; padding: 18px;">
        <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #818cf8;">${otp}</span>
      </div>
      <p style="font-size: 12px; color: #94a3b8;">
        This OTP expires in <strong>15 minutes</strong>.
      </p>
    </div>
  `;

  await sendEmail({
    to,
    subject: `${otp} is your ${displayBrand} password reset code`,
    text: `Hi ${name}, your ${displayBrand} password reset OTP is: ${otp}. It expires in 15 minutes.`,
    html,
    brand,
  });
};

export interface EnrollmentInvoiceEmailPayload {
  to: string;
  studentName: string;
  academyName: string;
  academyPortalUrl: string;
  courseTitle: string;
  invoiceNumber: string;
  transactionId: string;
  baseAmountBDT: number;
  feeAmountBDT: number;
  totalAmountBDT: number;
  currency: string;
  gatewayLabel: string;
  paidAt: Date;
  pdfBuffer: Buffer;
  brand?: EmailBrandContext;
}

export const sendEnrollmentInvoiceEmail = async (
  payload: EnrollmentInvoiceEmailPayload
): Promise<void> => {
  const displayBrand =
    payload.brand?.brandName?.trim() || payload.academyName || "ShikhaiBD";
  const isTenantBrand =
    displayBrand.toLowerCase() !== "shikhaibd" &&
    displayBrand.toLowerCase() !== "shikhai";

  const safeStudent = escapeHtml(payload.studentName);
  const safeBrand = escapeHtml(displayBrand);
  const safeCourse = escapeHtml(payload.courseTitle);
  const safeTranId = escapeHtml(payload.transactionId);
  const safeInvoiceNo = escapeHtml(payload.invoiceNumber);
  const safeGateway = escapeHtml(payload.gatewayLabel);
  const dashboardUrl = `${payload.academyPortalUrl.replace(/\/+$/, "")}/dashboard/student`;

  const paidDateStr = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(payload.paidAt);

  const headerHtml = isTenantBrand
    ? `<h2 style="margin: 0 0 6px; font-size: 22px; color: #ffffff;">${safeBrand}</h2>`
    : `<h2 style="margin: 0 0 6px; font-size: 22px; color: #ffffff;">Shikhai<span style="color: #16B8D4;">BD</span></h2>`;

  const feeRowHtml =
    payload.feeAmountBDT > 0
      ? `<tr>
          <td style="padding: 8px 0; color: #94a3b8; font-size: 13px;">Gateway &amp; Processing Fee</td>
          <td style="padding: 8px 0; color: #e2e8f0; font-size: 13px; text-align: right;">BDT ${payload.feeAmountBDT.toLocaleString("en-US")}</td>
        </tr>`
      : "";

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 580px; margin: 0 auto; background: #05050a; color: #ffffff; border-radius: 16px; padding: 32px; border: 1px solid #1e293b;">
      <div style="border-bottom: 1px solid #1e293b; padding-bottom: 18px; margin-bottom: 22px;">
        ${headerHtml}
        <p style="margin: 0; font-size: 13px; color: #22d3ee; font-weight: 600;">
          Enrollment Confirmed &amp; Official Invoice
        </p>
      </div>

      <p style="font-size: 14px; line-height: 1.6; color: #e2e8f0; margin-top: 0;">
        Assalamu Alaikum <strong>${safeStudent}</strong>,<br/>
        Congratulations! You have successfully enrolled in <strong>${safeCourse}</strong> at <strong>${safeBrand}</strong>. Your official PDF invoice is attached to this email.
      </p>

      <div style="margin: 22px 0; background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 18px;">
        <table style="width: 100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 6px 0; color: #94a3b8; font-size: 13px;">Invoice Number</td>
            <td style="padding: 6px 0; color: #ffffff; font-size: 13px; font-weight: 600; text-align: right;">${safeInvoiceNo}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #94a3b8; font-size: 13px;">Transaction ID</td>
            <td style="padding: 6px 0; color: #e2e8f0; font-family: monospace; font-size: 12px; text-align: right;">${safeTranId}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #94a3b8; font-size: 13px;">Academy</td>
            <td style="padding: 6px 0; color: #ffffff; font-size: 13px; text-align: right;">${safeBrand}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #94a3b8; font-size: 13px;">Payment Date</td>
            <td style="padding: 6px 0; color: #e2e8f0; font-size: 13px; text-align: right;">${paidDateStr}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #94a3b8; font-size: 13px;">Payment Gateway</td>
            <td style="padding: 6px 0; color: #e2e8f0; font-size: 13px; text-align: right;">${safeGateway}</td>
          </tr>
          <tr>
            <td colspan="2" style="border-top: 1px solid #1e293b; padding-top: 8px;"></td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #94a3b8; font-size: 13px;">Course Fee</td>
            <td style="padding: 6px 0; color: #e2e8f0; font-size: 13px; text-align: right;">BDT ${payload.baseAmountBDT.toLocaleString("en-US")}</td>
          </tr>
          ${feeRowHtml}
          <tr>
            <td style="padding: 10px 0 4px; color: #ffffff; font-size: 15px; font-weight: 700;">Total Paid</td>
            <td style="padding: 10px 0 4px; color: #34d399; font-size: 16px; font-weight: 700; text-align: right;">BDT ${payload.totalAmountBDT.toLocaleString("en-US")}</td>
          </tr>
        </table>
      </div>

      <div style="text-align: center; margin: 26px 0 18px;">
        <a href="${dashboardUrl}" style="display: inline-block; background: #4f46e5; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 24px; border-radius: 10px;">
          Start Learning Now &rarr;
        </a>
      </div>

      <p style="font-size: 12px; color: #94a3b8; line-height: 1.5; margin-bottom: 0;">
        Need help? Simply reply to this email to contact <strong>${safeBrand}</strong> directly.
      </p>
    </div>
  `;

  const text = [
    `Assalamu Alaikum ${payload.studentName},`,
    ``,
    `You have successfully enrolled in "${payload.courseTitle}" at ${displayBrand}.`,
    `Invoice Number: ${payload.invoiceNumber}`,
    `Transaction ID: ${payload.transactionId}`,
    `Total Paid: ${payload.currency} ${payload.totalAmountBDT}`,
    `Gateway: ${payload.gatewayLabel}`,
    `Start learning: ${dashboardUrl}`,
    ``,
    `Your official PDF invoice is attached to this email.`,
  ].join("\n");

  await sendEmail({
    to: payload.to,
    subject: `Enrollment Confirmed: ${payload.courseTitle} — ${displayBrand}`,
    text,
    html,
    brand: payload.brand,
    attachments: [
      {
        filename: `Invoice-${payload.transactionId}.pdf`,
        content: payload.pdfBuffer,
        contentType: "application/pdf",
      },
    ],
  });
};
