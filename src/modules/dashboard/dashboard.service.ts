import { Course } from "../courses/course.model.js";
import { Enrollment } from "../enrollments/enrollment.model.js";
import { Payment } from "../payments/payment.model.js";
import { SupportTicket } from "../support/support.model.js";
import { User } from "../users/user.model.js";
import type { AuthenticatedUser } from "../../types/common.types.js";

export const getStudentDashboard = async (studentId: string) => {
  const [enrollments, payments, openTickets] = await Promise.all([
    Enrollment.find({ studentId })
      .populate("courseId", "title slug thumbnail category level price")
      .populate("instructorId", "name academyName academySlug")
      .sort({ createdAt: -1 })
      .lean(),
    Payment.find({ userId: studentId })
      .populate("courseId", "title slug")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    SupportTicket.countDocuments({
      userId: studentId,
      status: { $ne: "Resolved" },
    }),
  ]);

  const activeCount = enrollments.filter((e) =>
    ["Paid", "Approved", "Completed"].includes(e.status)
  ).length;
  const completedCount = enrollments.filter(
    (e) => e.status === "Completed"
  ).length;
  const pendingCount = enrollments.filter((e) => e.status === "Pending").length;
  const totalSpentBDT = payments
    .filter((p) => p.verified && p.status === "completed")
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  return {
    stats: {
      totalEnrolled: enrollments.length,
      activeCourses: activeCount,
      completedCount,
      pendingEnrollments: pendingCount,
      totalSpentBDT,
      openTickets,
    },
    enrollments,
    payments,
  };
};

export const getInstructorDashboard = async (actor: AuthenticatedUser) => {
  // Team members (invited teacher, moderator, support) operate on their academy owner's tenantInstructorId
  const instructorId = actor.tenantInstructorId || actor.id;

  const [academy, courses, enrollments] = await Promise.all([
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

  return {
    stats: {
      totalCourses: courses.length,
      publishedCourses: courses.filter((c) => c.isPublished).length,
      totalStudents: paidEnrollments.length,
      pendingApprovals,
      totalEarningsBDT,
    },
    academy,
    courses,
    enrollments,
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

export const getAdminDashboard = async () => {
  const [
    totalUsers,
    totalInstructors,
    totalCourses,
    totalEnrollments,
    openSupportTickets,
    verifiedPayments,
    recentEnrollments,
    recentPayments,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: "instructor" }),
    Course.countDocuments(),
    Enrollment.countDocuments(),
    SupportTicket.countDocuments({ status: { $ne: "Resolved" } }),
    Payment.find({ verified: true, status: "completed" })
      .select("amount paidAt createdAt provider paymentType")
      .lean(),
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
      .sort({ createdAt: -1 })
      .limit(30)
      .lean(),
  ]);

  const totalRevenueBDT = verifiedPayments.reduce(
    (sum, p) => sum + (p.amount || 0),
    0
  );

  // Build last 6 months revenue chart series from real verified payments
  const now = new Date();
  const buckets: { key: string; month: string; revenue: number; transactions: number }[] = [];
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
    const dt = new Date(pay.paidAt || pay.createdAt);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    const bucket = bucketMap.get(key);
    if (bucket) {
      bucket.revenue += pay.amount || 0;
      bucket.transactions += 1;
    }
  }

  return {
    stats: {
      totalUsers,
      totalInstructors,
      totalCourses,
      totalEnrollments,
      totalRevenueBDT,
      openSupportTickets,
    },
    revenueChart: buckets.map(({ month, revenue, transactions }) => ({
      month,
      revenue,
      transactions,
    })),
    recentEnrollments,
    recentPayments,
  };
};
