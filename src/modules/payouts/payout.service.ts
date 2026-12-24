import { Types } from "mongoose";
import { Payment } from "../payments/payment.model.js";
import { User } from "../users/user.model.js";
import { Payout } from "./payout.model.js";
import { AppError } from "../../utils/AppError.js";

export const getMyPayoutSummary = async (instructorId: string) => {
  const ownerObjectId = new Types.ObjectId(instructorId);

  const [payments, payouts] = await Promise.all([
    Payment.find({
      instructorId: ownerObjectId,
      paymentType: "course_enrollment",
      verified: true,
      status: "completed",
    })
      .select("gatewayOwner baseAmount netPayableBDT amount platformFeeBDT")
      .lean(),
    Payout.find({ instructorId: ownerObjectId })
      .sort({ paidAt: -1 })
      .limit(50)
      .lean(),
  ]);

  let platformManagedEarnedBDT = 0;
  let ownGatewayEarnedBDT = 0;

  for (const p of payments) {
    const net = p.netPayableBDT || p.baseAmount || p.amount || 0;
    if (p.gatewayOwner === "tenant") {
      ownGatewayEarnedBDT += net;
    } else {
      platformManagedEarnedBDT += net;
    }
  }

  const totalDisbursedBDT = payouts.reduce((sum, r) => sum + r.amountBDT, 0);
  const pendingDueBDT = Math.max(0, platformManagedEarnedBDT - totalDisbursedBDT);

  return {
    platformManagedEarnedBDT,
    ownGatewayEarnedBDT,
    totalDisbursedBDT,
    pendingDueBDT,
    payouts,
  };
};

export const getAdminPayoutLedger = async () => {
  const [payments, payouts, instructors] = await Promise.all([
    Payment.find({
      paymentType: "course_enrollment",
      gatewayOwner: "platform",
      verified: true,
      status: "completed",
      instructorId: { $exists: true },
    })
      .select("instructorId baseAmount netPayableBDT platformFeeBDT amount")
      .lean(),
    Payout.find().sort({ paidAt: -1 }).lean(),
    User.find({ role: { $in: ["instructor", "admin"] }, tenantScope: "platform" })
      .select("name email academyName academySlug paymentConfig")
      .lean(),
  ]);

  const byInstructor = new Map<
    string,
    {
      totalCollectedBDT: number;
      platformProfitBDT: number;
      ownerPayableBDT: number;
      alreadyDisbursedBDT: number;
      salesCount: number;
    }
  >();

  for (const p of payments) {
    const key = p.instructorId?.toString();
    if (!key) continue;
    const entry = byInstructor.get(key) || {
      totalCollectedBDT: 0,
      platformProfitBDT: 0,
      ownerPayableBDT: 0,
      alreadyDisbursedBDT: 0,
      salesCount: 0,
    };
    entry.totalCollectedBDT += p.amount || 0;
    entry.platformProfitBDT += p.platformFeeBDT || 0;
    entry.ownerPayableBDT += p.netPayableBDT || p.baseAmount || p.amount || 0;
    entry.salesCount += 1;
    byInstructor.set(key, entry);
  }

  for (const r of payouts) {
    const key = r.instructorId.toString();
    const entry = byInstructor.get(key) || {
      totalCollectedBDT: 0,
      platformProfitBDT: 0,
      ownerPayableBDT: 0,
      alreadyDisbursedBDT: 0,
      salesCount: 0,
    };
    entry.alreadyDisbursedBDT += r.amountBDT;
    byInstructor.set(key, entry);
  }

  const ledger = instructors
    .map((inst) => {
      const id = inst._id.toString();
      const stats = byInstructor.get(id) || {
        totalCollectedBDT: 0,
        platformProfitBDT: 0,
        ownerPayableBDT: 0,
        alreadyDisbursedBDT: 0,
        salesCount: 0,
      };
      const dueNowBDT = Math.max(
        0,
        stats.ownerPayableBDT - stats.alreadyDisbursedBDT
      );
      return {
        instructorId: id,
        name: inst.name,
        email: inst.email,
        academyName: inst.academyName || `${inst.name} Academy`,
        academySlug: inst.academySlug,
        gatewayMode: inst.paymentConfig?.mode || "platform",
        payoutMethod: inst.paymentConfig?.payoutMethod || "bkash",
        payoutAccountNumber: inst.paymentConfig?.payoutAccountNumber || "",
        payoutAccountName: inst.paymentConfig?.payoutAccountName || "",
        ...stats,
        dueNowBDT,
      };
    })
    .filter((row) => row.salesCount > 0 || row.alreadyDisbursedBDT > 0)
    .sort((a, b) => b.dueNowBDT - a.dueNowBDT);

  const totalPlatformProfitBDT = ledger.reduce(
    (sum, r) => sum + r.platformProfitBDT,
    0
  );
  const totalDueAllAcademiesBDT = ledger.reduce(
    (sum, r) => sum + r.dueNowBDT,
    0
  );

  return {
    totalPlatformProfitBDT,
    totalDueAllAcademiesBDT,
    ledger,
    recentPayouts: payouts.slice(0, 30),
  };
};

export interface RecordPayoutPayload {
  instructorId: string;
  amountBDT: number;
  method: "bkash" | "nagad" | "bank";
  accountNumber: string;
  referenceId: string;
  notes?: string;
}

export const recordAdminDisbursement = async (
  adminId: string,
  payload: RecordPayoutPayload
) => {
  const summary = await getMyPayoutSummary(payload.instructorId);
  if (payload.amountBDT <= 0) {
    throw new AppError("Disbursement amount must be greater than 0", 400);
  }
  if (payload.amountBDT > summary.pendingDueBDT) {
    throw new AppError(
      `Amount exceeds pending due balance (৳${summary.pendingDueBDT})`,
      400
    );
  }

  return Payout.create({
    instructorId: payload.instructorId,
    amountBDT: payload.amountBDT,
    method: payload.method,
    accountNumber: payload.accountNumber.trim(),
    referenceId: payload.referenceId.trim(),
    notes: payload.notes?.trim() || undefined,
    paidByAdminId: adminId,
    paidAt: new Date(),
  });
};
