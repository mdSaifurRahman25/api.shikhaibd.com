import { createHmac } from "node:crypto";
import { env } from "../../../config/env.js";
import { AppError } from "../../../utils/AppError.js";

const EPS_DEFAULT_SANDBOX_URL = "https://sandboxpgapi.eps.com.bd";
const EPS_GET_TOKEN_PATH = "/v1/Auth/GetToken";
const EPS_INITIALIZE_PATH = "/v1/EPSEngine/InitializeEPS";
const EPS_VERIFY_PATH = "/v1/EPSEngine/CheckMerchantTransactionStatus";

const EPS_SUCCESS_STATUSES = new Set(["SUCCESS", "SUCCESSFUL", "COMPLETED"]);
const EPS_FAILED_STATUSES = new Set([
  "FAILED",
  "FAILURE",
  "FAIL",
  "DECLINED",
  "HARD_DECLINE",
  "REJECTED",
  "ERROR",
]);
const EPS_CANCELLED_STATUSES = new Set([
  "CANCEL",
  "CANCELLED",
  "CANCELED",
  "EXPIRED",
]);

export interface EpsCredentials {
  baseUrl: string;
  username: string;
  password: string;
  hashKey: string;
  merchantId: string;
  storeId: string;
}

let cachedToken: string | null = null;
let cachedTokenExpiry: number = 0;

const resolveEpsCredentials = (override?: EpsCredentials): EpsCredentials => {
  const creds: EpsCredentials = override ?? {
    baseUrl: env.EPS_BASE_URL || EPS_DEFAULT_SANDBOX_URL,
    username: env.EPS_USERNAME,
    password: env.EPS_PASSWORD,
    hashKey: env.EPS_HASH_KEY,
    merchantId: env.EPS_MERCHANT_ID,
    storeId: env.EPS_STORE_ID,
  };
  if (
    !creds.username ||
    !creds.password ||
    !creds.hashKey ||
    !creds.merchantId ||
    !creds.storeId
  ) {
    throw new AppError(
      "EPS payment gateway is not configured on the server.",
      503
    );
  }
  return {
    ...creds,
    baseUrl: (creds.baseUrl || EPS_DEFAULT_SANDBOX_URL).replace(/\/+$/, ""),
  };
};

/**
 * Generates EPS HMAC-SHA512 Base64 hash for the `x-hash` header.
 */
export const generateEpsHash = (value: string, hashKey = env.EPS_HASH_KEY): string => {
  return createHmac("sha512", Buffer.from(hashKey, "utf8"))
    .update(value, "utf8")
    .digest("base64");
};

/**
 * Fetches & caches an EPS Bearer token using username/password + HMAC-SHA512 x-hash.
 */
const getEpsToken = async (
  creds: EpsCredentials,
  isCustom: boolean,
  forceRefresh = false
): Promise<string> => {
  if (
    !isCustom &&
    !forceRefresh &&
    cachedToken &&
    Date.now() + 60_000 < cachedTokenExpiry
  ) {
    return cachedToken;
  }

  const hash = generateEpsHash(creds.username, creds.hashKey);
  const response = await fetch(`${creds.baseUrl}${EPS_GET_TOKEN_PATH}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-hash": hash,
    },
    body: JSON.stringify({
      userName: creds.username,
      password: creds.password,
    }),
  });

  if (!response.ok) {
    throw new AppError(`EPS token request failed (HTTP ${response.status})`, 502);
  }

  const data = (await response.json()) as {
    token?: string;
    expireDate?: string;
    errorMessage?: string;
  };

  if (!data.token) {
    throw new AppError(
      data.errorMessage || "Failed to authenticate with EPS gateway",
      502
    );
  }

  if (!isCustom) {
    cachedToken = data.token;
    const parsedExpiry = data.expireDate ? Date.parse(data.expireDate) : NaN;
    cachedTokenExpiry = Number.isFinite(parsedExpiry)
      ? parsedExpiry
      : Date.now() + 5 * 60 * 1000;
  }

  return data.token;
};

export interface EpsInitPayload {
  merchantTransactionId: string;
  customerOrderId: string;
  totalAmount: number;
  productName: string;
  productCategory: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerAddress: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipAddress?: string;
}

export const initEpsSession = async (
  payload: EpsInitPayload,
  overrideCreds?: EpsCredentials
): Promise<{
  gatewayPageUrl: string;
  epsTransactionId: string;
  raw: Record<string, unknown>;
}> => {
  const isCustom = Boolean(overrideCreds);
  const creds = resolveEpsCredentials(overrideCreds);

  const hash = generateEpsHash(payload.merchantTransactionId, creds.hashKey);
  const requestBody = {
    merchantId: creds.merchantId,
    storeId: creds.storeId,
    CustomerOrderId: payload.customerOrderId,
    merchantTransactionId: payload.merchantTransactionId,
    transactionTypeId: 1,
    financialEntityId: 0,
    transitionStatusId: 0,
    totalAmount: payload.totalAmount,
    ipAddress: payload.ipAddress || "0.0.0.0",
    version: "1",
    successUrl: payload.successUrl,
    failUrl: payload.failUrl,
    cancelUrl: payload.cancelUrl,
    customerName: payload.customerName.slice(0, 100),
    customerEmail: payload.customerEmail,
    CustomerAddress: payload.customerAddress.slice(0, 100),
    CustomerAddress2: "",
    CustomerCity: "Dhaka",
    CustomerState: "Dhaka",
    CustomerPostcode: "1000",
    CustomerCountry: "BD",
    CustomerPhone: payload.customerPhone.slice(0, 20),
    ShippingMethod: "NO",
    NoOfItem: "1",
    ProductName: payload.productName.slice(0, 250),
    ProductProfile: "non-physical-goods",
    ProductCategory: payload.productCategory,
    ValueA: payload.customerOrderId,
  };

  const executeInit = async (token: string) =>
    fetch(`${creds.baseUrl}${EPS_INITIALIZE_PATH}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hash": hash,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(requestBody),
    });

  let token = await getEpsToken(creds, isCustom);
  let response = await executeInit(token);

  if (response.status === 401) {
    token = await getEpsToken(creds, isCustom, true);
    response = await executeInit(token);
  }

  if (!response.ok) {
    throw new AppError(
      `EPS InitializeEPS failed (HTTP ${response.status})`,
      502
    );
  }

  const data = (await response.json()) as {
    TransactionId?: string;
    RedirectURL?: string;
    ErrorMessage?: string;
    ErrorCode?: string;
    [key: string]: unknown;
  };

  if (!data.RedirectURL || data.ErrorMessage || data.ErrorCode) {
    throw new AppError(
      data.ErrorMessage || "Failed to initialize EPS checkout session",
      502
    );
  }

  return {
    gatewayPageUrl: data.RedirectURL,
    epsTransactionId: data.TransactionId || "",
    raw: data,
  };
};

export interface EpsNormalizedStatus {
  state: "completed" | "failed" | "cancelled" | "pending";
  rawStatus: string;
  totalAmount: number;
  epsTransactionId: string;
  raw: Record<string, unknown>;
}

/**
 * Authoritative Server-to-Server EPS transaction status check.
 * EPS does not send webhooks/IPNs, so callbacks MUST always call this API.
 */
export const verifyEpsTransactionStatus = async (
  merchantTransactionId: string,
  overrideCreds?: EpsCredentials
): Promise<EpsNormalizedStatus> => {
  const isCustom = Boolean(overrideCreds);
  const creds = resolveEpsCredentials(overrideCreds);

  const hash = generateEpsHash(merchantTransactionId, creds.hashKey);
  const url = `${creds.baseUrl}${EPS_VERIFY_PATH}?merchantTransactionId=${encodeURIComponent(
    merchantTransactionId
  )}`;

  const executeVerify = async (token: string) =>
    fetch(url, {
      method: "GET",
      headers: {
        "x-hash": hash,
        Authorization: `Bearer ${token}`,
      },
    });

  let token = await getEpsToken(creds, isCustom);
  let response = await executeVerify(token);

  if (response.status === 401) {
    token = await getEpsToken(creds, isCustom, true);
    response = await executeVerify(token);
  }

  if (!response.ok) {
    throw new AppError(
      `EPS verification API failed (HTTP ${response.status})`,
      502
    );
  }

  const data = (await response.json()) as Record<string, unknown>;
  const rawStatus = String(
    data.Status ?? data.TransactionStatus ?? data.status ?? ""
  )
    .trim()
    .toUpperCase();

  let state: EpsNormalizedStatus["state"] = "pending";
  if (EPS_SUCCESS_STATUSES.has(rawStatus)) {
    state = "completed";
  } else if (EPS_FAILED_STATUSES.has(rawStatus)) {
    state = "failed";
  } else if (EPS_CANCELLED_STATUSES.has(rawStatus)) {
    state = "cancelled";
  }

  return {
    state,
    rawStatus,
    totalAmount: Number(data.TotalAmount ?? data.totalAmount ?? 0),
    epsTransactionId: String(
      data.EpsTransactionId ?? data.EPSTransactionId ?? ""
    ),
    raw: data,
  };
};
