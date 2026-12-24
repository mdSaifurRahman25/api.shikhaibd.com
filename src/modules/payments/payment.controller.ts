import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import * as paymentService from "./payment.service.js";

export const initSslCommerz = asyncHandler(async (req: Request, res: Response) => {
  const result = await paymentService.initSslCommerzPayment(req.user!, req.body);

  return sendResponse(res, {
    statusCode: 200,
    message: result.freeEnrollment
      ? "Free course enrolled successfully"
      : "SSLCommerz checkout session initialized",
    data: result,
  });
});

export const sslCommerzSuccess = asyncHandler(
  async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const tranId = String(body.tran_id || req.query.tran_id || "").trim();
    const frontendBaseUrl =
      await paymentService.resolvePaymentFrontendBaseUrl(tranId);

    try {
      await paymentService.verifyAndCompleteSslCommerzCallback(body);
      return res.redirect(
        302,
        `${frontendBaseUrl}/payment/success?tranId=${encodeURIComponent(tranId)}`
      );
    } catch {
      return res.redirect(
        302,
        `${frontendBaseUrl}/payment/failed?tranId=${encodeURIComponent(tranId)}&reason=verification_failed`
      );
    }
  }
);

export const sslCommerzFail = asyncHandler(async (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const tranId = String(body.tran_id || req.query.tran_id || "").trim();
  const frontendBaseUrl =
    await paymentService.resolvePaymentFrontendBaseUrl(tranId);

  await paymentService.markSslCommerzPaymentFailedOrCancelled(
    tranId,
    "failed",
    body
  );

  return res.redirect(
    302,
    `${frontendBaseUrl}/payment/failed?tranId=${encodeURIComponent(tranId)}`
  );
});

export const sslCommerzCancel = asyncHandler(
  async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const tranId = String(body.tran_id || req.query.tran_id || "").trim();
    const frontendBaseUrl =
      await paymentService.resolvePaymentFrontendBaseUrl(tranId);

    await paymentService.markSslCommerzPaymentFailedOrCancelled(
      tranId,
      "cancelled",
      body
    );

    return res.redirect(
      302,
      `${frontendBaseUrl}/payment/cancelled?tranId=${encodeURIComponent(tranId)}`
    );
  }
);

export const sslCommerzIpn = asyncHandler(async (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const result = await paymentService.verifyAndCompleteSslCommerzCallback(body);

  return sendResponse(res, {
    statusCode: 200,
    message: "SSLCommerz IPN verified and processed",
    data: result,
  });
});

export const getMyPayments = asyncHandler(async (req: Request, res: Response) => {
  const payments = await paymentService.getMyPayments(req.user!.id);
  return sendResponse(res, {
    statusCode: 200,
    message: "Payments fetched successfully",
    data: payments,
  });
});

export const getPaymentByTranId = asyncHandler(
  async (req: Request, res: Response) => {
    const payment = await paymentService.getPaymentByTranId(
      String(req.params.tranId),
      req.user!
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Payment receipt fetched successfully",
      data: payment,
    });
  }
);

export const downloadPaymentInvoicePdf = asyncHandler(
  async (req: Request, res: Response) => {
    const { filename, buffer } = await paymentService.generatePaymentInvoicePdf(
      String(req.params.tranId),
      req.user!
    );
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", String(buffer.length));
    return res.status(200).send(buffer);
  }
);

export const resendPaymentInvoice = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await paymentService.resendPaymentInvoiceEmail(
      String(req.params.tranId),
      req.user!
    );
    return sendResponse(res, {
      statusCode: 200,
      message: `Invoice PDF emailed to ${result.sentTo}`,
      data: result,
    });
  }
);

export const getAllPayments = asyncHandler(async (_req: Request, res: Response) => {
  const payments = await paymentService.getAllPayments();
  return sendResponse(res, {
    statusCode: 200,
    message: "All payments fetched successfully",
    data: payments,
  });
});

export const getCourseFeeQuote = asyncHandler(
  async (req: Request, res: Response) => {
    const courseId = String(req.query.courseId || "").trim();
    if (!courseId) {
      return sendResponse(res, {
        statusCode: 400,
        message: "courseId query parameter is required",
      });
    }
    const quote = await paymentService.getCourseFeeQuote(courseId);
    return sendResponse(res, {
      statusCode: 200,
      message: "Fee quote calculated successfully",
      data: quote,
    });
  }
);

export const initEps = asyncHandler(async (req: Request, res: Response) => {
  const result = await paymentService.initEpsPayment(
    req.user!,
    req.body,
    req.ip
  );

  return sendResponse(res, {
    statusCode: 200,
    message: result.freeEnrollment
      ? "Free course enrolled successfully"
      : "EPS checkout session initialized",
    data: result,
  });
});

const extractEpsTranId = (req: Request): string => {
  const body = (req.body || {}) as Record<string, unknown>;
  const query = req.query as Record<string, unknown>;
  return String(
    query.merchantTransactionId ||
      query.MerchantTransactionId ||
      body.merchantTransactionId ||
      body.MerchantTransactionId ||
      ""
  ).trim();
};

export const epsCallback = asyncHandler(async (req: Request, res: Response) => {
  const tranId = extractEpsTranId(req);
  const frontendBaseUrl =
    await paymentService.resolvePaymentFrontendBaseUrl(tranId);

  try {
    const result = await paymentService.verifyAndCompleteEpsTransaction(tranId);

    if (result.state === "completed") {
      return res.redirect(
        302,
        `${frontendBaseUrl}/payment/success?tranId=${encodeURIComponent(tranId)}&provider=eps`
      );
    }
    if (result.state === "cancelled") {
      return res.redirect(
        302,
        `${frontendBaseUrl}/payment/cancelled?tranId=${encodeURIComponent(tranId)}`
      );
    }
    if (result.state === "pending") {
      return res.redirect(
        302,
        `${frontendBaseUrl}/payment/success?tranId=${encodeURIComponent(tranId)}&provider=eps&pending=1`
      );
    }

    return res.redirect(
      302,
      `${frontendBaseUrl}/payment/failed?tranId=${encodeURIComponent(tranId)}`
    );
  } catch {
    return res.redirect(
      302,
      `${frontendBaseUrl}/payment/failed?tranId=${encodeURIComponent(tranId)}&reason=verification_failed`
    );
  }
});

export const verifyEpsStatus = asyncHandler(
  async (req: Request, res: Response) => {
    const tranId = String(req.params.tranId || "").trim();
    // Enforce ownership before verifying
    await paymentService.getPaymentByTranId(tranId, req.user!);
    const result = await paymentService.verifyAndCompleteEpsTransaction(tranId);
    const updated = await paymentService.getPaymentByTranId(tranId, req.user!);

    return sendResponse(res, {
      statusCode: 200,
      message: "EPS payment status checked",
      data: { ...result, payment: updated },
    });
  }
);
