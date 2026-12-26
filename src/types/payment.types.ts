import type { SubscriptionPlan } from "./common.types.js";

export type PaidSubscriptionPlan = Exclude<SubscriptionPlan, "free">;

/**
 * Server-side authoritative SaaS monthly subscription prices (in BDT).
 * Never trust client-submitted prices during checkout.
 */
export const SAAS_PLAN_PRICES_BDT: Record<PaidSubscriptionPlan, number> = {
  exam_pro: 990,
  starter: 1990,
  essential: 1990,
  complete: 3990,
  growth: 3990,
  scale: 6990,
};

export interface SslCommerzInitPayload {
  totalAmount: number;
  currency: "BDT";
  tranId: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
  productName: string;
  productCategory: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
}

export interface SslCommerzInitResponse {
  status: string;
  failedreason?: string;
  sessionkey?: string;
  GatewayPageURL?: string;
  [key: string]: unknown;
}

export interface SslCommerzValidationResponse {
  status: string;
  tran_date?: string;
  tran_id?: string;
  val_id?: string;
  amount?: string;
  store_amount?: string;
  currency?: string;
  bank_tran_id?: string;
  card_type?: string;
  card_issuer?: string;
  [key: string]: unknown;
}
