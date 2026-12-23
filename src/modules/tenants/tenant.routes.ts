import { Router } from "express";
import { resolveTenantByHost } from "./tenant.controller.js";

const router = Router();

router.get("/resolve", resolveTenantByHost);

export default router;
