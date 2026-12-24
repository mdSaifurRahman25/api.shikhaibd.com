import { env } from "../../../config/env.js";
import { AppError } from "../../../utils/AppError.js";
import type {
  SslCommerzInitPayload,
  SslCommerzInitResponse,
  SslCommerzValidationResponse,
} from "../../../types/payment.types.js";

export interface SslCommerzCredentials {
  storeId: string;
  storePass: string;
  isLive: boolean;
}

const resolveSslCredentials = (
  override?: SslCommerzCredentials
): SslCommerzCredentials => {
  const creds: SslCommerzCredentials = override ?? {
    storeId: env.SSLCOMMERZ_STORE_ID,
    storePass: env.SSLCOMMERZ_STORE_PASS,
    isLive: env.SSLCOMMERZ_IS_LIVE,
  };
  if (!creds.storeId || !creds.storePass) {
    throw new AppError(
      "SSLCommerz payment gateway is not configured on the server.",
      503
    );
  }
  return creds;
};

const getSslCommerzBaseUrl = (isLive: boolean): string =>
  isLive
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";

/**
 * Initiates an SSLCommerz Sandbox/Live checkout session via official REST v4 API.
 * Returns the hosted GatewayPageURL where the student completes bKash/Nagad/Card payment.
 */
export const initSslCommerzSession = async (
  payload: SslCommerzInitPayload,
  overrideCreds?: SslCommerzCredentials
): Promise<{
  gatewayPageUrl: string;
  sessionKey: string;
  raw: SslCommerzInitResponse;
}> => {
  const creds = resolveSslCredentials(overrideCreds);

  const body = new URLSearchParams({
    store_id: creds.storeId,
    store_passwd: creds.storePass,
    total_amount: String(payload.totalAmount),
    currency: payload.currency,
    tran_id: payload.tranId,
    success_url: payload.successUrl,
    fail_url: payload.failUrl,
    cancel_url: payload.cancelUrl,
    ipn_url: payload.ipnUrl,
    shipping_method: "NO",
    product_name: payload.productName.slice(0, 250),
    product_category: payload.productCategory,
    product_profile: "non-physical-goods",
    cus_name: payload.customerName,
    cus_email: payload.customerEmail,
    cus_add1: payload.customerAddress,
    cus_city: "Dhaka",
    cus_country: "Bangladesh",
    cus_phone: payload.customerPhone,
  });

  const response = await fetch(
    `${getSslCommerzBaseUrl(creds.isLive)}/gwprocess/v4/api.php`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    }
  );

  if (!response.ok) {
    throw new AppError(
      `SSLCommerz gateway returned HTTP ${response.status}`,
      502
    );
  }

  const data = (await response.json()) as SslCommerzInitResponse;

  if (data.status !== "SUCCESS" || !data.GatewayPageURL) {
    throw new AppError(
      data.failedreason || "Failed to initialize SSLCommerz payment session",
      502
    );
  }

  return {
    gatewayPageUrl: data.GatewayPageURL,
    sessionKey: data.sessionkey || "",
    raw: data,
  };
};

/**
 * Server-to-Server Payment Validation API.
 * NEVER trust a browser redirect alone — always verify `val_id` directly with SSLCommerz.
 */
export const validateSslCommerzPayment = async (
  valId: string,
  overrideCreds?: SslCommerzCredentials
): Promise<SslCommerzValidationResponse> => {
  const creds = resolveSslCredentials(overrideCreds);

  const query = new URLSearchParams({
    val_id: valId,
    store_id: creds.storeId,
    store_passwd: creds.storePass,
    format: "json",
  });

  const response = await fetch(
    `${getSslCommerzBaseUrl(creds.isLive)}/validator/api/validationserverAPI.php?${query.toString()}`,
    { method: "GET" }
  );

  if (!response.ok) {
    throw new AppError(
      `SSLCommerz validation API returned HTTP ${response.status}`,
      502
    );
  }

  return (await response.json()) as SslCommerzValidationResponse;
};
