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
    ? `<h2 style="margin: 0 0 4px; font-family: Georgia, serif; font-size: 22px; color: #ffffff;">${safeBrand}</h2>`
    : `<h2 style="margin: 0 0 4px; font-family: Georgia, serif; font-size: 22px; color: #ffffff;">Shikhai<span style="color: #4ade80;">BD</span></h2>`;

  const html = `
    <div style="background: #f7f5f0; padding: 28px 16px; font-family: 'Segoe UI', Arial, sans-serif;">
      <div style="max-width: 540px; margin: 0 auto; background: #ffffff; color: #16181d; border-radius: 16px; overflow: hidden; border: 1px solid #e8e4dc;">
        <div style="background: #122019; padding: 22px 28px;">
          ${headerHtml}
          <p style="margin: 0; font-size: 12px; color: #86efac; font-weight: 600; letter-spacing: 0.4px;">Verify your email address</p>
        </div>
        <div style="padding: 28px;">
          <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.65; color: #44403c;">
            Assalamu Alaikum <strong style="color: #16181d;">${safeName}</strong>,<br/>
            Use the 6-digit verification code below to activate your <strong style="color: #16181d;">${safeBrand}</strong> account:
          </p>
          <div style="margin: 22px 0; text-align: center; background: #edf6f0; border: 1px solid #c8e2d2; border-radius: 12px; padding: 18px;">
            <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #166534;">${otp}</span>
          </div>
          <p style="margin: 0; font-size: 12px; color: #78716c; line-height: 1.55;">
            This code expires in <strong style="color: #16181d;">15 minutes</strong>. If you did not create a ${safeBrand} account, you can safely ignore this email.
          </p>
        </div>
      </div>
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
    ? `<h2 style="margin: 0 0 4px; font-family: Georgia, serif; font-size: 22px; color: #ffffff;">${safeBrand}</h2>`
    : `<h2 style="margin: 0 0 4px; font-family: Georgia, serif; font-size: 22px; color: #ffffff;">Shikhai<span style="color: #4ade80;">BD</span></h2>`;

  const html = `
    <div style="background: #f7f5f0; padding: 28px 16px; font-family: 'Segoe UI', Arial, sans-serif;">
      <div style="max-width: 540px; margin: 0 auto; background: #ffffff; color: #16181d; border-radius: 16px; overflow: hidden; border: 1px solid #e8e4dc;">
        <div style="background: #122019; padding: 22px 28px;">
          ${headerHtml}
          <p style="margin: 0; font-size: 12px; color: #86efac; font-weight: 600; letter-spacing: 0.4px;">Password Reset Request</p>
        </div>
        <div style="padding: 28px;">
          <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.65; color: #44403c;">
            Hi <strong style="color: #16181d;">${safeName}</strong>,<br/>
            Use the 6-digit OTP below to reset your <strong style="color: #16181d;">${safeBrand}</strong> password:
          </p>
          <div style="margin: 22px 0; text-align: center; background: #edf6f0; border: 1px solid #c8e2d2; border-radius: 12px; padding: 18px;">
            <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #166534;">${otp}</span>
          </div>
          <p style="margin: 0; font-size: 12px; color: #78716c;">
            This OTP expires in <strong style="color: #16181d;">15 minutes</strong>.
          </p>
        </div>
      </div>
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
  const dashboardUrl = `${payload.academyPortalUrl.replace(/\/+$/, "")}/portal`;

  const paidDateStr = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(payload.paidAt);

  const headerHtml = isTenantBrand
    ? `<h2 style="margin: 0 0 4px; font-family: Georgia, serif; font-size: 22px; color: #ffffff;">${safeBrand}</h2>`
    : `<h2 style="margin: 0 0 4px; font-family: Georgia, serif; font-size: 22px; color: #ffffff;">Shikhai<span style="color: #4ade80;">BD</span></h2>`;

  const feeRowHtml =
    payload.feeAmountBDT > 0
      ? `<tr>
          <td style="padding: 8px 0; color: #57534e; font-size: 13px;">Gateway &amp; Processing Fee</td>
          <td style="padding: 8px 0; color: #16181d; font-size: 13px; text-align: right;">BDT ${payload.feeAmountBDT.toLocaleString("en-US")}</td>
        </tr>`
      : "";

  const html = `
    <div style="background: #f7f5f0; padding: 28px 16px; font-family: 'Segoe UI', Arial, sans-serif;">
      <div style="max-width: 580px; margin: 0 auto; background: #ffffff; color: #16181d; border-radius: 16px; overflow: hidden; border: 1px solid #e8e4dc;">
        <div style="background: #122019; padding: 22px 28px;">
          ${headerHtml}
          <p style="margin: 0; font-size: 12px; color: #86efac; font-weight: 600; letter-spacing: 0.4px;">
            Enrollment Confirmed &amp; Official Invoice
          </p>
        </div>

        <div style="padding: 28px;">
          <p style="font-size: 14px; line-height: 1.65; color: #44403c; margin-top: 0;">
            Assalamu Alaikum <strong style="color: #16181d;">${safeStudent}</strong>,<br/>
            Congratulations! You have successfully enrolled in <strong style="color: #16181d;">${safeCourse}</strong> at <strong style="color: #16181d;">${safeBrand}</strong>. Here is your official invoice copy:
          </p>

          <div style="margin: 22px 0; background: #faf8f5; border: 1px solid #e8e4dc; border-radius: 12px; padding: 18px;">
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 6px 0; color: #57534e; font-size: 13px;">Invoice Number</td>
                <td style="padding: 6px 0; color: #16181d; font-size: 13px; font-weight: 600; text-align: right;">${safeInvoiceNo}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #57534e; font-size: 13px;">Transaction ID</td>
                <td style="padding: 6px 0; color: #292524; font-family: monospace; font-size: 12px; text-align: right;">${safeTranId}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #57534e; font-size: 13px;">Academy</td>
                <td style="padding: 6px 0; color: #16181d; font-size: 13px; font-weight: 600; text-align: right;">${safeBrand}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #57534e; font-size: 13px;">Payment Date</td>
                <td style="padding: 6px 0; color: #292524; font-size: 13px; text-align: right;">${paidDateStr}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #57534e; font-size: 13px;">Payment Gateway</td>
                <td style="padding: 6px 0; color: #292524; font-size: 13px; text-align: right;">${safeGateway}</td>
              </tr>
              <tr>
                <td colspan="2" style="border-top: 1px solid #e8e4dc; padding-top: 8px;"></td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #57534e; font-size: 13px;">Course Fee</td>
                <td style="padding: 6px 0; color: #16181d; font-size: 13px; text-align: right;">BDT ${payload.baseAmountBDT.toLocaleString("en-US")}</td>
              </tr>
              ${feeRowHtml}
              <tr>
                <td style="padding: 10px 0 4px; color: #16181d; font-size: 15px; font-weight: 700;">Total Paid</td>
                <td style="padding: 10px 0 4px; color: #166534; font-size: 16px; font-weight: 700; text-align: right;">BDT ${payload.totalAmountBDT.toLocaleString("en-US")}</td>
              </tr>
            </table>
          </div>

          <div style="text-align: center; margin: 26px 0 18px;">
            <a href="${dashboardUrl}" style="display: inline-block; background: #1b6b44; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 24px; border-radius: 10px;">
              Start Learning Now &rarr;
            </a>
          </div>

          <p style="font-size: 12px; color: #78716c; line-height: 1.5; margin-bottom: 0;">
            Need help? Simply reply to this email to contact <strong style="color: #16181d;">${safeBrand}</strong> directly.
          </p>
        </div>
      </div>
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
  ].join("\n");

  await sendEmail({
    to: payload.to,
    subject: `Enrollment Confirmed: ${payload.courseTitle} — ${displayBrand}`,
    text,
    html,
    brand: payload.brand,
  });
};
