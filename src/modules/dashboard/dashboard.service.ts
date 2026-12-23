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
  const instructorId =
    actor.role === "moderator" && actor.tenantInstructorId
      ? actor.tenantInstructorId
      : actor.id;

  const [academy, courses, enrollments] = await Promise.all([
    User.findById(instructorId)
      .select(
        "name email phone academyName academySlug customDomain isCustomDomainVerified academyBrand subscriptionPlan subscriptionStatus subscriptionExpiresAt"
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
