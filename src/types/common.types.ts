export type UserRole =
  | "student"
  | "instructor"
  | "moderator"
  | "support"
  | "admin";

export type SubscriptionPlan =
  | "free"
  | "exam_pro"
  | "starter"
  | "essential"
  | "complete"
  | "growth"
  | "scale";

export type SubscriptionStatus = "active" | "trial" | "expired";

export type CourseLevel = "beginner" | "intermediate" | "advanced";

export type EnrollmentStatus =
  | "Pending"
  | "Paid"
  | "Approved"
  | "Completed"
  | "Cancelled";

export type PaymentProvider = "sslcommerz" | "eps";

export type PaymentType = "course_enrollment" | "saas_subscription";

export type PaymentStatus = "pending" | "completed" | "failed" | "cancelled";

export type SupportTicketStatus = "Open" | "In Progress" | "Resolved";

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  academySlug?: string;
  tenantInstructorId?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
