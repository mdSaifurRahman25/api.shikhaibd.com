import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env.js";
import { AppError } from "./AppError.js";

let cachedTransporter: Transporter | null = null;

const getTransporter = (): Transporter => {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    throw new AppError(
      "SMTP email service is not configured on the server. Please configure SMTP_HOST, SMTP_USER, and SMTP_PASS.",
      503
    );
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE || env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    });
  }

  return cachedTransporter;
};

interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export const sendEmail = async (options: SendMailOptions): Promise<void> => {
  const transporter = getTransporter();
  const from = env.SMTP_FROM || `ShikhaiBD <${env.SMTP_USER}>`;

  try {
    await transporter.sendMail({
      from,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
  } catch (error) {
    console.error("[ShikhaiBD Mailer Error]:", error);
    throw new AppError(
      "Could not send verification email. Please verify SMTP settings or try again.",
      502
    );
  }
};

export const sendVerificationOtpEmail = async (
  to: string,
  name: string,
  otp: string
): Promise<void> => {
  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #05050a; color: #ffffff; border-radius: 16px; padding: 32px; border: 1px solid #1e293b;">
      <h2 style="margin: 0 0 8px; font-size: 22px; color: #ffffff;">Shikhai<span style="color: #16B8D4;">BD</span></h2>
      <p style="margin: 0 0 20px; font-size: 13px; color: #94a3b8;">Verify your email address</p>
      <p style="font-size: 14px; line-height: 1.6; color: #e2e8f0;">
        Assalamu Alaikum <strong>${name}</strong>,<br/>
        Use the 6-digit verification code below to activate your ShikhaiBD account:
      </p>
      <div style="margin: 24px 0; text-align: center; background: #0f172a; border: 1px solid #4f46e5; border-radius: 12px; padding: 18px;">
        <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #22d3ee;">${otp}</span>
      </div>
      <p style="font-size: 12px; color: #94a3b8; line-height: 1.5;">
        This code expires in <strong>15 minutes</strong>. If you did not create a ShikhaiBD account, you can safely ignore this email.
      </p>
    </div>
  `;

  await sendEmail({
    to,
    subject: `${otp} is your ShikhaiBD verification code`,
    text: `Assalamu Alaikum ${name}, your ShikhaiBD email verification code is: ${otp}. It expires in 15 minutes.`,
    html,
  });
};

export const sendPasswordResetOtpEmail = async (
  to: string,
  name: string,
  otp: string
): Promise<void> => {
  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #05050a; color: #ffffff; border-radius: 16px; padding: 32px; border: 1px solid #1e293b;">
      <h2 style="margin: 0 0 8px; font-size: 22px; color: #ffffff;">Shikhai<span style="color: #16B8D4;">BD</span></h2>
      <p style="margin: 0 0 20px; font-size: 13px; color: #94a3b8;">Password Reset Request</p>
      <p style="font-size: 14px; line-height: 1.6; color: #e2e8f0;">
        Hi <strong>${name}</strong>,<br/>
        Use the 6-digit OTP below to reset your ShikhaiBD password:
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
    subject: `${otp} is your ShikhaiBD password reset code`,
    text: `Hi ${name}, your ShikhaiBD password reset OTP is: ${otp}. It expires in 15 minutes.`,
    html,
  });
};
