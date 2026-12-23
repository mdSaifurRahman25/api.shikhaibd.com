import { Enrollment } from "../enrollments/enrollment.model.js";
import { Payment } from "../payments/payment.model.js";
import { SupportTicket } from "../support/support.model.js";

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
