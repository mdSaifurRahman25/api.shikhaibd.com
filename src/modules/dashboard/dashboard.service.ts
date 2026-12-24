import { listStudentAnnouncements } from "../announcements/announcement.service.js";
import { Course } from "../courses/course.model.js";
import { LessonComment } from "../courses/lessonComment.model.js";
import { Enrollment } from "../enrollments/enrollment.model.js";
import { Payment } from "../payments/payment.model.js";
import { Payout } from "../payouts/payout.model.js";
import { SupportTicket } from "../support/support.model.js";
import { User } from "../users/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type { AuthenticatedUser } from "../../types/common.types.js";

export const getStudentDashboard = async (studentId: string) => {
  const [rawEnrollments, payments, openTickets, announcements] =
    await Promise.all([
      Enrollment.find({ studentId })
        .populate("courseId", "title slug thumbnail category level price modules")
        .populate("instructorId", "name academyName academySlug")
        .sort({ createdAt: -1 })
        .lean(),
      Payment.find({ userId: studentId })
        .populate("courseId", "title slug")
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
      SupportTicket.countDocuments({
        userId: studentId,
        status: { $ne: "Resolved" },
      }),
      listStudentAnnouncements(studentId),
    ]);

  const enrollments = rawEnrollments.map((enr) => {
    const courseObj =
      enr.courseId && typeof enr.courseId === "object"
        ? (enr.courseId as unknown as {
            _id: unknown;
            title: string;
            slug: string;
            thumbnail?: string;
            category?: string;
            level?: string;
            price?: number;
            modules?: { lessons?: { _id?: unknown }[] }[];
          })
        : null;

    const totalLessonsCount =
      courseObj?.modules?.reduce(
        (sum, m) => sum + (m.lessons?.length || 0),
        0
      ) || 0;
    const completedIds = Array.isArray(enr.completedLessonIds)
      ? enr.completedLessonIds
      : [];
    const completedLessonsCount =
      enr.status === "Completed"
        ? totalLessonsCount
        : Math.min(completedIds.length, totalLessonsCount);
    const progressPercent =
      enr.status === "Completed"
        ? 100
        : totalLessonsCount > 0
          ? Math.round((completedLessonsCount / totalLessonsCount) * 100)
          : 0;

    return {
      ...enr,
      courseId: courseObj
        ? {
            _id: String(courseObj._id),
            title: courseObj.title,
            slug: courseObj.slug,
            thumbnail: courseObj.thumbnail,
            category: courseObj.category,
            level: courseObj.level,
            price: courseObj.price,
          }
        : enr.courseId,
      totalLessonsCount,
      completedLessonsCount,
      progressPercent,
    };
  });

  const activeEnrollments = enrollments.filter((e) =>
    ["Paid", "Approved", "Completed"].includes(e.status)
  );
  const completedEnrollments = enrollments.filter(
    (e) => e.status === "Completed"
  );
  const pendingCount = enrollments.filter((e) => e.status === "Pending").length;
  const totalSpentBDT = payments
    .filter((p) => p.verified && p.status === "completed")
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  const averageProgressPercent =
    activeEnrollments.length > 0
      ? Math.round(
          activeEnrollments.reduce((sum, e) => sum + e.progressPercent, 0) /
            activeEnrollments.length
        )
      : 0;

  const certificates = completedEnrollments.map((enr) => {
    const courseObj =
      enr.courseId && typeof enr.courseId === "object"
        ? (enr.courseId as { title?: string; slug?: string })
        : {};
    const instObj =
      enr.instructorId && typeof enr.instructorId === "object"
        ? (enr.instructorId as { name?: string; academyName?: string })
        : {};
    return {
      enrollmentId: enr._id.toString(),
      certificateCode: `CERT-${enr._id.toString().slice(-8).toUpperCase()}`,
      courseTitle: courseObj.title || "Course",
      courseSlug: courseObj.slug || "",
      academyName: instObj.academyName || instObj.name || "Academy",
      issuedAt: enr.completedAt || enr.updatedAt || enr.createdAt,
    };
  });

  return {
    stats: {
      totalEnrolled: enrollments.length,
      activeCourses: activeEnrollments.length,
      completedCount: completedEnrollments.length,
      pendingEnrollments: pendingCount,
      totalSpentBDT,
      openTickets,
      averageProgressPercent,
      certificatesCount: certificates.length,
    },
    enrollments,
    payments,
    certificates,
    announcements,
  };
};

export type AdminDateRange =
  | "today"
  | "yesterday"
  | "7d"
  | "14d"
  | "28d"
  | "month"
  | "all";

const VALID_RANGES = new Set<AdminDateRange>([
  "today",
  "yesterday",
  "7d",
  "14d",
  "28d",
  "month",
  "all",
]);

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const getDhakaDateBounds = (
  range: AdminDateRange
): { start?: Date; end?: Date } => {
  if (range === "all") return {};

  const dhakaNow = new Date(Date.now() + DHAKA_OFFSET_MS);
  const startOfTodayDhakaMs =
    Date.UTC(
      dhakaNow.getUTCFullYear(),
      dhakaNow.getUTCMonth(),
      dhakaNow.getUTCDate()
    ) - DHAKA_OFFSET_MS;

  switch (range) {
    case "today":
      return { start: new Date(startOfTodayDhakaMs) };
    case "yesterday":
      return {
        start: new Date(startOfTodayDhakaMs - DAY_MS),
        end: new Date(startOfTodayDhakaMs),
      };
    case "7d":
      return { start: new Date(startOfTodayDhakaMs - 6 * DAY_MS) };
    case "14d":
      return { start: new Date(startOfTodayDhakaMs - 13 * DAY_MS) };
    case "28d":
      return { start: new Date(startOfTodayDhakaMs - 27 * DAY_MS) };
    case "month": {
      const startOfMonthDhakaMs =
        Date.UTC(dhakaNow.getUTCFullYear(), dhakaNow.getUTCMonth(), 1) -
        DHAKA_OFFSET_MS;
      return { start: new Date(startOfMonthDhakaMs) };
    }
    default:
      return {};
  }
};

export const getInstructorDashboard = async (
  actor: AuthenticatedUser,
  rawRange?: string
) => {
  // Team members (invited teacher, moderator, support) operate on their academy owner's tenantInstructorId
  const instructorId = actor.tenantInstructorId || actor.id;
  const range: AdminDateRange =
    rawRange && VALID_RANGES.has(rawRange as AdminDateRange)
      ? (rawRange as AdminDateRange)
      : "all";
  const { start, end } = getDhakaDateBounds(range);
  const inRange = (dt: Date): boolean => {
    if (start && dt < start) return false;
    if (end && dt >= end) return false;
    return true;
  };

  const [academy, courses, enrollments, academyPayments, academyPayouts] =
    await Promise.all([
      User.findById(instructorId)
        .select(
          "name email phone academyName academySlug customDomain isCustomDomainVerified academyBrand customSmtp paymentConfig subscriptionPlan subscriptionStatus subscriptionExpiresAt"
        )
        .lean(),
      Course.find({ instructorId }).sort({ createdAt: -1 }).lean(),
      Enrollment.find({ instructorId })
        .populate("studentId", "name email phone avatar")
        .populate("courseId", "title slug price seatLimit enrolledCount")
        .sort({ createdAt: -1 })
        .lean(),
      Payment.find({
        instructorId,
        paymentType: "course_enrollment",
      })
        .populate("userId", "name email")
        .populate("courseId", "title slug")
        .sort({ createdAt: -1 })
        .lean(),
      Payout.find({ instructorId }).select("amountBDT").lean(),
    ]);

  const paidEnrollments = enrollments.filter((e) =>
    ["Paid", "Approved", "Completed"].includes(e.status)
  );
  const totalEarningsBDT = paidEnrollments.reduce(
    (sum, e) => sum + (e.amount || 0),
    0
  );
  const pendingApprovals = enrollments.filter(
    (e) => e.status === "Paid"
  ).length;

  let rangeEarningsBDT = 0;
  let epsEarningsBDT = 0;
  let sslEarningsBDT = 0;
  let rangeSalesCount = 0;
  let allTimeManagedPayableBDT = 0;

  for (const p of academyPayments) {
    if (!p.verified || p.status !== "completed") continue;
    const net = p.netPayableBDT || p.baseAmount || p.amount || 0;
    if (p.gatewayOwner !== "tenant") {
      allTimeManagedPayableBDT += net;
    }

    const dt = new Date(p.paidAt || p.createdAt);
    if (!inRange(dt)) continue;

    rangeEarningsBDT += net;
    rangeSalesCount += 1;
    if (p.provider === "eps") epsEarningsBDT += net;
    else if (p.provider === "sslcommerz") sslEarningsBDT += net;
  }

  const totalDisbursedBDT = academyPayouts.reduce(
    (sum, r) => sum + (r.amountBDT || 0),
    0
  );
  const pendingPayoutDueBDT = Math.max(
    0,
    allTimeManagedPayableBDT - totalDisbursedBDT
  );

  return {
    stats: {
      totalCourses: courses.length,
      publishedCourses: courses.filter((c) => c.isPublished).length,
      totalStudents: paidEnrollments.length,
      pendingApprovals,
      totalEarningsBDT,
    },
    financials: {
      range,
      rangeEarningsBDT,
      epsEarningsBDT,
      sslEarningsBDT,
      rangeSalesCount,
      totalDisbursedBDT,
      pendingPayoutDueBDT,
    },
    academy,
    courses,
    enrollments,
    recentPayments: academyPayments.slice(0, 40),
  };
};

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export const getAdminDashboard = async (rawRange?: string) => {
  const range: AdminDateRange =
    rawRange && VALID_RANGES.has(rawRange as AdminDateRange)
      ? (rawRange as AdminDateRange)
      : "all";
  const { start, end } = getDhakaDateBounds(range);

  const [
    totalUsers,
    superAdmins,
    platformModerators,
    platformSupportStaff,
    academyOwners,
    academyTeamStaff,
    totalStudents,
    totalCourses,
    totalEnrollments,
    openSupportTickets,
    verifiedPayments,
    allPayouts,
    courseCountByInstructor,
    studentCountByInstructor,
    recentEnrollments,
    recentPayments,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: "admin" }),
    User.countDocuments({ role: "moderator", tenantScope: "platform" }),
    User.countDocuments({ role: "support", tenantScope: "platform" }),
    User.find({ role: "instructor", tenantScope: "platform" })
      .select(
        "name email academyName academySlug customDomain isCustomDomainVerified paymentConfig.mode subscriptionPlan subscriptionStatus isBlocked createdAt"
      )
      .sort({ createdAt: -1 })
      .lean(),
    User.countDocuments({
      tenantScope: { $ne: "platform" },
      role: { $in: ["instructor", "moderator", "support"] },
    }),
    User.countDocuments({ role: "student" }),
    Course.countDocuments(),
    Enrollment.countDocuments(),
    SupportTicket.countDocuments({
      status: { $ne: "Resolved" },
      targetScope: { $ne: "tenant" },
    }),
    Payment.find({ verified: true, status: "completed" })
      .select(
        "amount baseAmount netPayableBDT platformFeeBDT gatewayOwner paidAt createdAt provider paymentType"
      )
      .lean(),
    Payout.find().select("amountBDT").lean(),
    Course.aggregate<{ _id: string; count: number }>([
      { $group: { _id: { $toString: "$instructorId" }, count: { $sum: 1 } } },
    ]),
    Enrollment.aggregate<{ _id: string; count: number }>([
      {
        $match: {
          status: { $in: ["Paid", "Approved", "Completed"] },
        },
      },
      { $group: { _id: { $toString: "$instructorId" }, count: { $sum: 1 } } },
    ]),
    Enrollment.find()
      .populate("studentId", "name email")
      .populate("courseId", "title slug price")
      .populate("instructorId", "name academyName")
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
    Payment.find()
      .populate("userId", "name email")
      .populate("courseId", "title slug")
      .populate("instructorId", "name academyName academySlug")
      .sort({ createdAt: -1 })
      .limit(40)
      .lean(),
  ]);

  const inSelectedRange = (dt: Date): boolean => {
    if (start && dt < start) return false;
    if (end && dt >= end) return false;
    return true;
  };

  let totalRevenueBDT = 0;
  let allTimeManagedOwnerPayableBDT = 0;

  let managedGrossCollectedBDT = 0;
  let managedTransactions = 0;
  let managedOwnerPayableBDT = 0;
  let managedPlatformProfitBDT = 0;

  const epsStats = { collectedBDT: 0, profitBDT: 0, transactions: 0 };
  const sslStats = { collectedBDT: 0, profitBDT: 0, transactions: 0 };

  let saasSubscriptionRevenueBDT = 0;
  let saasSubscriptionCount = 0;

  for (const p of verifiedPayments) {
    const amount = p.amount || 0;
    const ownerPayable = p.netPayableBDT || p.baseAmount || amount;
    const profit = p.platformFeeBDT || 0;
    const isManagedCourse =
      p.paymentType === "course_enrollment" && p.gatewayOwner !== "tenant";
    const isSaasSub = p.paymentType === "saas_subscription";

    if (isManagedCourse || isSaasSub) {
      totalRevenueBDT += amount;
    }
    if (isManagedCourse) {
      allTimeManagedOwnerPayableBDT += ownerPayable;
    }

    const paidDate = new Date(p.paidAt || p.createdAt);
    if (!inSelectedRange(paidDate)) continue;

    if (isManagedCourse) {
      managedGrossCollectedBDT += amount;
      managedTransactions += 1;
      managedOwnerPayableBDT += ownerPayable;
      managedPlatformProfitBDT += profit;

      if (p.provider === "eps") {
        epsStats.collectedBDT += amount;
        epsStats.profitBDT += profit;
        epsStats.transactions += 1;
      } else if (p.provider === "sslcommerz") {
        sslStats.collectedBDT += amount;
        sslStats.profitBDT += profit;
        sslStats.transactions += 1;
      }
    } else if (isSaasSub) {
      saasSubscriptionRevenueBDT += amount;
      saasSubscriptionCount += 1;
    }
  }

  const totalDisbursedAllTimeBDT = allPayouts.reduce(
    (sum, r) => sum + (r.amountBDT || 0),
    0
  );
  const pendingPayoutDueAllTimeBDT = Math.max(
    0,
    allTimeManagedOwnerPayableBDT - totalDisbursedAllTimeBDT
  );

  // Build last 6 months revenue chart series from platform-collected verified payments
  const now = new Date();
  const buckets: {
    key: string;
    month: string;
    revenue: number;
    transactions: number;
  }[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    buckets.push({
      key,
      month: `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`,
      revenue: 0,
      transactions: 0,
    });
  }

  const bucketMap = new Map(buckets.map((b) => [b.key, b]));
  for (const pay of verifiedPayments) {
    const isTenantDirect =
      pay.paymentType === "course_enrollment" && pay.gatewayOwner === "tenant";
    if (isTenantDirect) continue;

    const dt = new Date(pay.paidAt || pay.createdAt);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    const bucket = bucketMap.get(key);
    if (bucket) {
      bucket.revenue += pay.amount || 0;
      bucket.transactions += 1;
    }
  }

  const coursesMap = new Map(
    courseCountByInstructor.map((item) => [item._id, item.count])
  );
  const studentsMap = new Map(
    studentCountByInstructor.map((item) => [item._id, item.count])
  );

  const businesses = academyOwners.map((owner) => {
    const id = owner._id.toString();
    return {
      _id: id,
      name: owner.name,
      email: owner.email,
      academyName: owner.academyName || owner.name,
      academySlug: owner.academySlug,
      customDomain: owner.customDomain,
      isCustomDomainVerified: Boolean(owner.isCustomDomainVerified),
      gatewayMode:
        owner.paymentConfig?.mode === "custom" ? "custom" : "platform",
      subscriptionPlan: owner.subscriptionPlan || "free",
      subscriptionStatus: owner.subscriptionStatus || "active",
      coursesCount: coursesMap.get(id) || 0,
      studentsCount: studentsMap.get(id) || 0,
      isBlocked: Boolean(owner.isBlocked),
      createdAt: owner.createdAt,
    };
  });

  return {
    stats: {
      totalUsers,
      totalInstructors: academyOwners.length,
      totalCourses,
      totalEnrollments,
      totalRevenueBDT,
      openSupportTickets,
    },
    platformTeam: {
      superAdmins,
      moderators: platformModerators,
      supportStaff: platformSupportStaff,
      openSupportTickets,
    },
    ecosystem: {
      totalBusinesses: academyOwners.length,
      academyTeamStaff,
      totalStudents,
      totalCourses,
      totalEnrollments,
    },
    financials: {
      range,
      managedGrossCollectedBDT,
      managedTransactions,
      managedOwnerPayableBDT,
      managedPlatformProfitBDT,
      eps: epsStats,
      sslcommerz: sslStats,
      saasSubscriptionRevenueBDT,
      saasSubscriptionCount,
      pendingPayoutDueAllTimeBDT,
    },
    businesses,
    revenueChart: buckets.map(({ month, revenue, transactions }) => ({
      month,
      revenue,
      transactions,
    })),
    recentEnrollments,
    recentPayments,
  };
};

/**
 * 360-degree individual business / multi-tenant academy analytics for Super Admin.
 */
export const getAdminBusinessAnalytics = async (
  businessId: string,
  rawRange?: string
) => {
  const owner = await User.findById(businessId)
    .select(
      "name email phone avatar role academyName academySlug customDomain isCustomDomainVerified academyBrand customSmtp.enabled paymentConfig.mode paymentConfig.payoutMethod subscriptionPlan subscriptionStatus subscriptionExpiresAt isBlocked createdAt"
    )
    .lean();

  if (!owner) {
    throw new AppError("Business / Academy not found", 404);
  }

  const range: AdminDateRange =
    rawRange && VALID_RANGES.has(rawRange as AdminDateRange)
      ? (rawRange as AdminDateRange)
      : "all";
  const { start, end } = getDhakaDateBounds(range);
  const inRange = (dt: Date): boolean => {
    if (start && dt < start) return false;
    if (end && dt >= end) return false;
    return true;
  };

  const tenantScopeKey = `tenant:${owner._id.toString()}`;

  const [
    teachersCount,
    moderatorsCount,
    supportStaffCount,
    registeredStudentsCount,
    courses,
    enrollments,
    coursePayments,
    subscriptionPayments,
    payouts,
    openPlatformTickets,
    openStudentTickets,
  ] = await Promise.all([
    User.countDocuments({ tenantScope: tenantScopeKey, role: "instructor" }),
    User.countDocuments({ tenantScope: tenantScopeKey, role: "moderator" }),
    User.countDocuments({ tenantScope: tenantScopeKey, role: "support" }),
    User.countDocuments({ tenantScope: tenantScopeKey, role: "student" }),
    Course.find({ instructorId: owner._id })
      .select("title slug category price isPublished enrolledCount seatLimit createdAt")
      .sort({ enrolledCount: -1 })
      .lean(),
    Enrollment.find({ instructorId: owner._id })
      .select("studentId courseId amount status createdAt")
      .lean(),
    Payment.find({
      instructorId: owner._id,
      paymentType: "course_enrollment",
    })
      .select(
        "courseId amount baseAmount netPayableBDT platformFeeBDT gatewayOwner provider status verified paidAt createdAt"
      )
      .lean(),
    Payment.find({
      userId: owner._id,
      paymentType: "saas_subscription",
      verified: true,
      status: "completed",
    })
      .select("amount provider subscriptionPlan paidAt createdAt")
      .lean(),
    Payout.find({ instructorId: owner._id }).select("amountBDT paidAt").lean(),
    SupportTicket.countDocuments({
      userId: owner._id,
      targetScope: { $ne: "tenant" },
      status: { $ne: "Resolved" },
    }),
    SupportTicket.countDocuments({
      tenantInstructorId: owner._id,
      targetScope: "tenant",
      status: { $ne: "Resolved" },
    }),
  ]);

  // Unique enrolled students (in case a student enrolled via legacy flow)
  const uniqueStudentIds = new Set(
    enrollments.map((e) => e.studentId?.toString()).filter(Boolean)
  );
  const totalStudents = Math.max(registeredStudentsCount, uniqueStudentIds.size);

  const publishedCourses = courses.filter((c) => c.isPublished).length;
  const draftCourses = courses.length - publishedCourses;
  const completedEnrollments = enrollments.filter(
    (e) => e.status === "Completed"
  ).length;
  const paidEnrollments = enrollments.filter((e) =>
    ["Paid", "Approved", "Completed"].includes(e.status)
  ).length;

  let businessGrossSalesBDT = 0;
  let businessNetEarningsBDT = 0;
  let managedGrossBDT = 0;
  let ownGatewayGrossBDT = 0;
  let epsSalesBDT = 0;
  let epsProfitBDT = 0;
  let sslSalesBDT = 0;
  let sslProfitBDT = 0;
  let platformGatewayProfitBDT = 0;
  let verifiedSalesCount = 0;
  let pendingOrFailedCheckouts = 0;
  let allTimeManagedPayableBDT = 0;

  const courseRevenueMap = new Map<
    string,
    { revenueBDT: number; salesCount: number }
  >();

  for (const p of coursePayments) {
    const isVerified = Boolean(p.verified && p.status === "completed");
    const ownerPayable = p.netPayableBDT || p.baseAmount || p.amount || 0;
    const isManaged = p.gatewayOwner !== "tenant";

    if (isVerified && isManaged) {
      allTimeManagedPayableBDT += ownerPayable;
    }

    const dt = new Date(p.paidAt || p.createdAt);
    if (!inRange(dt)) continue;

    if (!isVerified) {
      pendingOrFailedCheckouts += 1;
      continue;
    }

    verifiedSalesCount += 1;
    businessGrossSalesBDT += p.amount || 0;
    businessNetEarningsBDT += ownerPayable;

    const profit = isManaged ? p.platformFeeBDT || 0 : 0;
    if (isManaged) {
      managedGrossBDT += p.amount || 0;
      platformGatewayProfitBDT += profit;
    } else {
      ownGatewayGrossBDT += p.amount || 0;
    }

    if (p.provider === "eps") {
      epsSalesBDT += p.amount || 0;
      epsProfitBDT += profit;
    } else if (p.provider === "sslcommerz") {
      sslSalesBDT += p.amount || 0;
      sslProfitBDT += profit;
    }

    if (p.courseId) {
      const cId = p.courseId.toString();
      const prev = courseRevenueMap.get(cId) || { revenueBDT: 0, salesCount: 0 };
      prev.revenueBDT += ownerPayable;
      prev.salesCount += 1;
      courseRevenueMap.set(cId, prev);
    }
  }

  let platformSubscriptionIncomeBDT = 0;
  let subscriptionPaymentsCount = 0;
  for (const sub of subscriptionPayments) {
    const dt = new Date(sub.paidAt || sub.createdAt);
    if (!inRange(dt)) continue;
    platformSubscriptionIncomeBDT += sub.amount || 0;
    subscriptionPaymentsCount += 1;
  }

  const totalDisbursedBDT = payouts.reduce(
    (sum, r) => sum + (r.amountBDT || 0),
    0
  );
  const pendingPayoutDueBDT = Math.max(
    0,
    allTimeManagedPayableBDT - totalDisbursedBDT
  );

  const totalAttempts = verifiedSalesCount + pendingOrFailedCheckouts;
  const checkoutConversionRate =
    totalAttempts > 0
      ? Math.round((verifiedSalesCount / totalAttempts) * 100)
      : 0;
  const averageOrderValueBDT =
    verifiedSalesCount > 0
      ? Math.round(businessGrossSalesBDT / verifiedSalesCount)
      : 0;
  const courseCompletionRate =
    paidEnrollments > 0
      ? Math.round((completedEnrollments / paidEnrollments) * 100)
      : 0;

  const topCourses = courses
    .map((c) => {
      const rev = courseRevenueMap.get(c._id.toString()) || {
        revenueBDT: 0,
        salesCount: 0,
      };
      return {
        _id: c._id.toString(),
        title: c.title,
        slug: c.slug,
        category: c.category,
        price: c.price,
        isPublished: c.isPublished,
        enrolledCount: c.enrolledCount || 0,
        salesCount: rev.salesCount,
        revenueBDT: rev.revenueBDT,
      };
    })
    .sort((a, b) => b.revenueBDT - a.revenueBDT || b.enrolledCount - a.enrolledCount)
    .slice(0, 6);

  const livePortalUrl =
    owner.customDomain && owner.isCustomDomainVerified
      ? `https://${owner.customDomain}`
      : owner.academySlug
        ? `https://${owner.academySlug}.shikhaibd.com`
        : null;

  return {
    range,
    profile: {
      _id: owner._id.toString(),
      name: owner.name,
      email: owner.email,
      phone: owner.phone,
      academyName: owner.academyName || owner.name,
      academySlug: owner.academySlug,
      customDomain: owner.customDomain,
      isCustomDomainVerified: Boolean(owner.isCustomDomainVerified),
      livePortalUrl,
      logoUrl: owner.academyBrand?.logoUrl,
      gatewayMode:
        owner.paymentConfig?.mode === "custom" ? "custom" : "platform",
      payoutMethod: owner.paymentConfig?.payoutMethod,
      customSmtpEnabled: Boolean(owner.customSmtp?.enabled),
      subscriptionPlan: owner.subscriptionPlan || "free",
      subscriptionStatus: owner.subscriptionStatus || "active",
      subscriptionExpiresAt: owner.subscriptionExpiresAt,
      isBlocked: Boolean(owner.isBlocked),
      createdAt: owner.createdAt,
    },
    teamAndAudience: {
      teachersCount,
      moderatorsCount,
      supportStaffCount,
      totalStudents,
      publishedCourses,
      draftCourses,
      totalEnrollments: enrollments.length,
    },
    financials: {
      businessGrossSalesBDT,
      businessNetEarningsBDT,
      managedGrossBDT,
      ownGatewayGrossBDT,
      epsSalesBDT,
      epsProfitBDT,
      sslSalesBDT,
      sslProfitBDT,
      platformGatewayProfitBDT,
      platformSubscriptionIncomeBDT,
      subscriptionPaymentsCount,
      totalPlatformIncomeFromBusinessBDT:
        platformGatewayProfitBDT + platformSubscriptionIncomeBDT,
      allTimeManagedPayableBDT,
      totalDisbursedBDT,
      pendingPayoutDueBDT,
    },
    health: {
      verifiedSalesCount,
      pendingOrFailedCheckouts,
      checkoutConversionRate,
      averageOrderValueBDT,
      courseCompletionRate,
      openPlatformTickets,
      openStudentTickets,
    },
    topCourses,
  };
};

/**
 * 360-degree individual student analytics scoped strictly to the requesting academy.
 */
export const getAcademyStudentAnalytics = async (
  actor: AuthenticatedUser,
  studentId: string
) => {
  const academyOwnerId = actor.tenantInstructorId || actor.id;

  const student = await User.findById(studentId)
    .select("name email phone avatar academicProfile authProvider isBlocked tenantInstructorId tenantScope createdAt")
    .lean();

  if (!student) {
    throw new AppError("Student not found", 404);
  }

  const [enrollments, payments, academyCourseIds, supportTickets] =
    await Promise.all([
      Enrollment.find({ instructorId: academyOwnerId, studentId })
        .populate("courseId", "title slug price category")
        .sort({ createdAt: -1 })
        .lean(),
      Payment.find({
        instructorId: academyOwnerId,
        userId: studentId,
        paymentType: "course_enrollment",
      })
        .populate("courseId", "title slug price")
        .sort({ createdAt: -1 })
        .lean(),
      Course.find({ instructorId: academyOwnerId }).distinct("_id"),
      SupportTicket.find({
        userId: studentId,
        tenantInstructorId: academyOwnerId,
        targetScope: "tenant",
      })
        .select("subject category status createdAt updatedAt")
        .sort({ updatedAt: -1 })
        .lean(),
    ]);

  const belongsToTenant =
    student.tenantInstructorId?.toString() === academyOwnerId ||
    student.tenantScope === `tenant:${academyOwnerId}` ||
    enrollments.length > 0 ||
    payments.length > 0;

  if (!belongsToTenant) {
    throw new AppError("Student does not belong to your academy", 403);
  }

  const commentsCount =
    academyCourseIds.length > 0
      ? await LessonComment.countDocuments({
          userId: studentId,
          courseId: { $in: academyCourseIds },
        })
      : 0;

  const paidPayments = payments.filter(
    (p) => p.verified && p.status === "completed"
  );
  const abandonedPayments = payments.filter(
    (p) => !p.verified || p.status !== "completed"
  );
  const totalSpentBDT = paidPayments.reduce(
    (sum, p) => sum + (p.amount || 0),
    0
  );
  const paidEnrollments = enrollments.filter((e) =>
    ["Paid", "Approved", "Completed"].includes(e.status)
  );
  const completedCourses = enrollments.filter(
    (e) => e.status === "Completed"
  ).length;

  return {
    student: {
      _id: student._id.toString(),
      name: student.name,
      email: student.email,
      phone: student.phone,
      avatar: student.avatar,
      academicProfile: student.academicProfile,
      authProvider: student.authProvider,
      isBlocked: Boolean(student.isBlocked),
      createdAt: student.createdAt,
    },
    summary: {
      totalPaidCourses: paidEnrollments.length,
      completedCourses,
      totalSpentBDT,
      abandonedCheckoutsCount: abandonedPayments.length,
      commentsCount,
      supportTicketsCount: supportTickets.length,
    },
    enrollments,
    payments,
    abandonedPayments,
    supportTickets,
  };
};

/**
 * Staff / Teacher performance & activity profile scoped strictly to the academy owner's team.
 */
export const getAcademyStaffAnalytics = async (
  actor: AuthenticatedUser,
  memberId: string
) => {
  const academyOwnerId = actor.tenantInstructorId || actor.id;

  const member = await User.findOne({
    _id: memberId,
    tenantInstructorId: academyOwnerId,
  })
    .select("name email phone avatar role isBlocked createdAt")
    .lean();

  if (!member) {
    throw new AppError("Team member not found in your academy", 404);
  }

  const [academyCourses, handledTickets, academyCourseIds] = await Promise.all([
    Course.find({ instructorId: academyOwnerId })
      .select("title slug price enrolledCount isPublished")
      .lean(),
    SupportTicket.find({
      tenantInstructorId: academyOwnerId,
      targetScope: "tenant",
      "messages.senderId": member._id,
    })
      .select("subject status updatedAt messages")
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean(),
    Course.find({ instructorId: academyOwnerId }).distinct("_id"),
  ]);

  const commentsRepliedCount =
    academyCourseIds.length > 0
      ? await LessonComment.countDocuments({
          userId: member._id,
          courseId: { $in: academyCourseIds },
        })
      : 0;

  const ticketsResolvedCount = handledTickets.filter(
    (t) => t.status === "Resolved"
  ).length;

  return {
    member: {
      _id: member._id.toString(),
      name: member.name,
      email: member.email,
      phone: member.phone,
      avatar: member.avatar,
      role: member.role,
      isBlocked: Boolean(member.isBlocked),
      createdAt: member.createdAt,
    },
    metrics: {
      academyCoursesCount: academyCourses.length,
      totalCourseStudents: academyCourses.reduce(
        (sum, c) => sum + (c.enrolledCount || 0),
        0
      ),
      commentsRepliedCount,
      ticketsRepliedCount: handledTickets.length,
      ticketsResolvedCount,
    },
    recentTicketsHandled: handledTickets.map((t) => ({
      _id: t._id.toString(),
      subject: t.subject,
      status: t.status,
      updatedAt: t.updatedAt,
      repliesByMember: (t.messages || []).filter(
        (m) => m.senderId?.toString() === member._id.toString()
      ).length,
    })),
  };
};
