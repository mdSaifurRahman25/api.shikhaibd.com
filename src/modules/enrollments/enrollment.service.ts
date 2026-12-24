import { Course } from "../courses/course.model.js";
import { Enrollment } from "./enrollment.model.js";
import { AppError } from "../../utils/AppError.js";
import type {
  AuthenticatedUser,
  EnrollmentStatus,
} from "../../types/common.types.js";

const ACTIVE_ENROLLMENT_STATUSES: EnrollmentStatus[] = [
  "Pending",
  "Paid",
  "Approved",
  "Completed",
];

/**
 * Atomically reserves 1 seat ONLY IF enrolledCount < seatLimit.
 * Prevents race-condition overselling when two students pay for the last seat simultaneously.
 */
export const reserveCourseSeatAtomically = async (courseId: string) => {
  const updatedCourse = await Course.findOneAndUpdate(
    {
      _id: courseId,
      $or: [
        { isUnlimitedSeats: true },
        { seatLimit: { $lte: 0 } },
        { $expr: { $lt: ["$enrolledCount", "$seatLimit"] } },
      ],
    },
    { $inc: { enrolledCount: 1 } },
    { new: true }
  );

  if (!updatedCourse) {
    throw new AppError(
      "Sorry, all seats for this course batch are currently full.",
      409
    );
  }

  return updatedCourse;
};

export const releaseCourseSeatAtomically = async (courseId: string) => {
  await Course.findOneAndUpdate(
    { _id: courseId, enrolledCount: { $gt: 0 } },
    { $inc: { enrolledCount: -1 } }
  );
};

export const createEnrollment = async (
  student: AuthenticatedUser,
  courseId: string
) => {
  const course = await Course.findById(courseId);
  if (!course || !course.isPublished) {
    throw new AppError("Course not found or not available for enrollment", 404);
  }

  // Business Rule 1: Prevent Double Enrollment for same (studentId, courseId)
  const existingActive = await Enrollment.findOne({
    studentId: student.id,
    courseId: course._id,
    status: { $in: ACTIVE_ENROLLMENT_STATUSES },
  });

  if (existingActive) {
    if (existingActive.status === "Pending") {
      return existingActive;
    }
    throw new AppError("You are already enrolled in this course", 409);
  }

  // Business Rule 2: Enforce Seat Limit Capacity (skip if Unlimited Seats)
  if (
    !course.isUnlimitedSeats &&
    course.seatLimit > 0 &&
    course.enrolledCount >= course.seatLimit
  ) {
    throw new AppError(
      "Sorry, all seats for this course batch are currently full.",
      409
    );
  }

  // Free course: immediately reserve seat atomically and mark Approved
  if (course.price === 0) {
    await reserveCourseSeatAtomically(course._id.toString());
    return Enrollment.create({
      studentId: student.id,
      courseId: course._id,
      instructorId: course.instructorId,
      academySlug: course.academySlug,
      amount: 0,
      currency: "BDT",
      status: "Approved",
      approvedAt: new Date(),
    });
  }

  // Paid course: create Pending enrollment (seat reserved upon server-verified payment)
  return Enrollment.create({
    studentId: student.id,
    courseId: course._id,
    instructorId: course.instructorId,
    academySlug: course.academySlug,
    amount: course.price,
    currency: "BDT",
    status: "Pending",
  });
};

export const getStudentEnrollments = async (studentId: string) => {
  return Enrollment.find({ studentId })
    .populate("courseId", "title slug thumbnail category level price seatLimit enrolledCount")
    .populate("instructorId", "name academyName academySlug")
    .sort({ createdAt: -1 })
    .lean();
};

export const getInstructorEnrollments = async (actor: AuthenticatedUser) => {
  const instructorId =
    actor.role === "moderator" && actor.tenantInstructorId
      ? actor.tenantInstructorId
      : actor.id;

  return Enrollment.find({ instructorId })
    .populate("studentId", "name email phone avatar")
    .populate("courseId", "title slug price seatLimit enrolledCount")
    .sort({ createdAt: -1 })
    .lean();
};

export const getAllEnrollments = async () => {
  return Enrollment.find()
    .populate("studentId", "name email")
    .populate("courseId", "title slug price")
    .populate("instructorId", "name academyName academySlug")
    .sort({ createdAt: -1 })
    .lean();
};

export const cancelOwnPendingEnrollment = async (
  enrollmentId: string,
  studentId: string
) => {
  const enrollment = await Enrollment.findById(enrollmentId);
  if (!enrollment) {
    throw new AppError("Enrollment not found", 404);
  }

  if (enrollment.studentId.toString() !== studentId) {
    throw new AppError("You can only cancel your own enrollment", 403);
  }

  if (enrollment.status !== "Pending") {
    throw new AppError(
      `Cannot cancel an enrollment with status "${enrollment.status}"`,
      400
    );
  }

  enrollment.status = "Cancelled";
  await enrollment.save();
  return enrollment;
};

const ALLOWED_TRANSITIONS: Record<EnrollmentStatus, EnrollmentStatus[]> = {
  Pending: ["Cancelled"],
  Paid: ["Approved", "Cancelled"],
  Approved: ["Completed", "Cancelled"],
  Completed: [],
  Cancelled: [],
};

export const updateEnrollmentStatusByStaff = async (
  enrollmentId: string,
  actor: AuthenticatedUser,
  nextStatus: "Approved" | "Completed" | "Cancelled"
) => {
  const enrollment = await Enrollment.findById(enrollmentId);
  if (!enrollment) {
    throw new AppError("Enrollment not found", 404);
  }

  const effectiveInstructorId =
    actor.role === "moderator" && actor.tenantInstructorId
      ? actor.tenantInstructorId
      : actor.id;

  if (
    actor.role !== "admin" &&
    enrollment.instructorId.toString() !== effectiveInstructorId
  ) {
    throw new AppError(
      "You do not have permission to manage this enrollment",
      403
    );
  }

  const allowedNext = ALLOWED_TRANSITIONS[enrollment.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    throw new AppError(
      `Invalid status transition from "${enrollment.status}" to "${nextStatus}"`,
      400
    );
  }

  const prevStatus = enrollment.status;
  enrollment.status = nextStatus;

  if (nextStatus === "Approved") {
    enrollment.approvedAt = new Date();
  } else if (nextStatus === "Completed") {
    enrollment.completedAt = new Date();
  } else if (
    nextStatus === "Cancelled" &&
    (prevStatus === "Paid" || prevStatus === "Approved")
  ) {
    await releaseCourseSeatAtomically(enrollment.courseId.toString());
  }

  await enrollment.save();
  return enrollment;
};
