import { Types } from "mongoose";
import { Announcement } from "./announcement.model.js";
import { User } from "../users/user.model.js";
import { Course } from "../courses/course.model.js";
import { Enrollment } from "../enrollments/enrollment.model.js";
import { AppError } from "../../utils/AppError.js";

const resolveAcademyOwnerId = async (userId: string): Promise<{
  ownerId: Types.ObjectId;
  authorName: string;
  authorRole: string;
}> => {
  const user = await User.findById(userId)
    .select("name role tenantInstructorId")
    .lean();
  if (!user) {
    throw new AppError("User not found", 404);
  }
  const ownerId = user.tenantInstructorId
    ? new Types.ObjectId(user.tenantInstructorId.toString())
    : new Types.ObjectId(user._id.toString());

  return {
    ownerId,
    authorName: user.name,
    authorRole: user.role,
  };
};

export const createAnnouncement = async (
  userId: string,
  payload: {
    title: string;
    message: string;
    courseId?: string;
    priority?: "normal" | "important";
  }
) => {
  const { ownerId, authorName, authorRole } = await resolveAcademyOwnerId(userId);

  let resolvedCourseId: Types.ObjectId | null = null;
  if (payload.courseId && payload.courseId.trim() !== "" && payload.courseId !== "all") {
    if (!Types.ObjectId.isValid(payload.courseId)) {
      throw new AppError("Invalid course selection", 400);
    }
    const course = await Course.findOne({
      _id: payload.courseId,
      instructorId: ownerId,
    })
      .select("_id")
      .lean();
    if (!course) {
      throw new AppError("Selected course does not belong to your academy", 404);
    }
    resolvedCourseId = new Types.ObjectId(course._id.toString());
  }

  const created = await Announcement.create({
    instructorId: ownerId,
    authorId: new Types.ObjectId(userId),
    authorName,
    authorRole,
    courseId: resolvedCourseId,
    title: payload.title.trim(),
    message: payload.message.trim(),
    priority: payload.priority || "normal",
  });

  return Announcement.findById(created._id)
    .populate("courseId", "title slug")
    .lean();
};

export const listAcademyAnnouncements = async (userId: string) => {
  const { ownerId } = await resolveAcademyOwnerId(userId);
  return Announcement.find({ instructorId: ownerId })
    .populate("courseId", "title slug")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
};

export const deleteAnnouncement = async (
  announcementId: string,
  userId: string
) => {
  if (!Types.ObjectId.isValid(announcementId)) {
    throw new AppError("Invalid announcement ID", 400);
  }
  const { ownerId } = await resolveAcademyOwnerId(userId);
  const existing = await Announcement.findOne({
    _id: announcementId,
    instructorId: ownerId,
  });
  if (!existing) {
    throw new AppError("Announcement not found", 404);
  }
  await existing.deleteOne();
  return { deleted: true };
};

export const listStudentAnnouncements = async (studentId: string) => {
  const student = await User.findById(studentId)
    .select("tenantInstructorId")
    .lean();

  const activeEnrollments = await Enrollment.find({
    studentId,
    status: { $in: ["Approved", "Completed"] },
  })
    .select("courseId instructorId")
    .lean();

  const enrolledCourseIds = activeEnrollments
    .map((e) => e.courseId)
    .filter(Boolean);

  const academyOwnerIds = new Set<string>();
  if (student?.tenantInstructorId) {
    academyOwnerIds.add(student.tenantInstructorId.toString());
  }
  for (const enr of activeEnrollments) {
    if (enr.instructorId) {
      academyOwnerIds.add(enr.instructorId.toString());
    }
  }

  const ownerObjectIds = Array.from(academyOwnerIds).map(
    (id) => new Types.ObjectId(id)
  );

  if (ownerObjectIds.length === 0 && enrolledCourseIds.length === 0) {
    return [];
  }

  const orClauses: Record<string, unknown>[] = [];
  if (ownerObjectIds.length > 0) {
    // Academy-wide announcements (courseId === null)
    orClauses.push({
      instructorId: { $in: ownerObjectIds },
      courseId: null,
    });
  }
  if (enrolledCourseIds.length > 0) {
    // Course-specific announcements for student's enrolled courses
    orClauses.push({
      courseId: { $in: enrolledCourseIds },
    });
  }

  return Announcement.find({ $or: orClauses })
    .populate("courseId", "title slug")
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
};
