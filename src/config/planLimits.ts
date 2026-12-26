import type { SubscriptionPlan } from "../types/common.types.js";

export interface PlanQuotaConfig {
  label: string;
  maxCourses: number | null; // null = unlimited
  maxStaffSeats: number;
  allowDirectVideoUpload: boolean;
}

const PLAN_LIMITS: Record<SubscriptionPlan, PlanQuotaConfig> = {
  free: {
    label: "Free Forever",
    maxCourses: 1,
    maxStaffSeats: 0,
    allowDirectVideoUpload: false,
  },
  exam_pro: {
    label: "Exam Pro",
    maxCourses: 1,
    maxStaffSeats: 1,
    allowDirectVideoUpload: false,
  },
  starter: {
    label: "Starter",
    maxCourses: 5,
    maxStaffSeats: 0,
    allowDirectVideoUpload: true,
  },
  essential: {
    label: "Starter",
    maxCourses: 5,
    maxStaffSeats: 0,
    allowDirectVideoUpload: true,
  },
  growth: {
    label: "Growth",
    maxCourses: 25,
    maxStaffSeats: 3,
    allowDirectVideoUpload: true,
  },
  complete: {
    label: "Growth",
    maxCourses: 25,
    maxStaffSeats: 3,
    allowDirectVideoUpload: true,
  },
  scale: {
    label: "Scale",
    maxCourses: null,
    maxStaffSeats: 10,
    allowDirectVideoUpload: true,
  },
};

export const getPlanLimits = (
  plan?: string | null
): PlanQuotaConfig => {
  const key = (plan || "free").toLowerCase() as SubscriptionPlan;
  return PLAN_LIMITS[key] || PLAN_LIMITS.free;
};
