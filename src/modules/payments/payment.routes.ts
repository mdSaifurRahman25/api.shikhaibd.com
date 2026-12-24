import { Router } from "express";
import * as paymentController from "./payment.controller.js";
import { verifyToken, verifyRole } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { initSslCommerzSchema } from "./payment.validation.js";

const router = Router();

// Public fee breakdown quote for checkout (EPS vs SSLCommerz, Platform vs Tenant)
router.get("/fee-quote", paymentController.getCourseFeeQuote);

// SSLCommerz Sandbox / Live Gateway Routes
router.post(
  "/sslcommerz/init",
  verifyToken,
  validateRequest(initSslCommerzSchema),
  paymentController.initSslCommerz
);
router.post("/sslcommerz/success", paymentController.sslCommerzSuccess);
router.post("/sslcommerz/fail", paymentController.sslCommerzFail);
router.post("/sslcommerz/cancel", paymentController.sslCommerzCancel);
router.post("/sslcommerz/ipn", paymentController.sslCommerzIpn);

// EPS (Easy Payment System) Sandbox / Live Gateway Routes
router.post(
  "/eps/init",
  verifyToken,
  validateRequest(initSslCommerzSchema),
  paymentController.initEps
);
router.all("/eps/success", paymentController.epsCallback);
router.all("/eps/fail", paymentController.epsCallback);
router.all("/eps/cancel", paymentController.epsCallback);
router.post("/eps/verify/:tranId", verifyToken, paymentController.verifyEpsStatus);

// Authenticated Payment History & Receipts
router.get("/my", verifyToken, paymentController.getMyPayments);
router.get("/", verifyToken, verifyRole("admin"), paymentController.getAllPayments);
router.get("/:tranId/invoice.pdf", verifyToken, paymentController.downloadPaymentInvoicePdf);
router.post("/:tranId/resend-invoice", verifyToken, paymentController.resendPaymentInvoice);
router.get("/:tranId", verifyToken, paymentController.getPaymentByTranId);

export default router;
