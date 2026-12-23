import { Router } from "express";
import * as paymentController from "./payment.controller.js";
import { verifyToken, verifyRole } from "../../middlewares/auth.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { initSslCommerzSchema } from "./payment.validation.js";

const router = Router();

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

// Authenticated Payment History & Receipts
router.get("/my", verifyToken, paymentController.getMyPayments);
router.get("/", verifyToken, verifyRole("admin"), paymentController.getAllPayments);
router.get("/:tranId", verifyToken, paymentController.getPaymentByTranId);

export default router;
