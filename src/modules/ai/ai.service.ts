import { Types } from "mongoose";
import { AiKnowledge, type IAiKnowledge } from "./aiKnowledge.model.js";
import { AiQueryLog } from "./aiQueryLog.model.js";
import {
  callAiCompletion,
  type AiChatHistoryMessage,
} from "./openrouter.client.js";
import { User } from "../users/user.model.js";
import { Course } from "../courses/course.model.js";
import { Enrollment } from "../enrollments/enrollment.model.js";
import { AppError } from "../../utils/AppError.js";

const DAILY_STUDENT_CHAT_LIMIT = 20;
const DAILY_STUDENT_IMAGE_LIMIT = 5;

const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);

const rankKnowledgeEntries = (
  entries: Pick<IAiKnowledge, "topic" | "question" | "answer" | "tags">[],
  query: string,
  limit = 8
) => {
  const queryTokens = new Set(tokenize(query));
  if (queryTokens.size === 0) return entries.slice(0, limit);

  const scored = entries.map((entry) => {
    const haystack = `${entry.topic} ${entry.question} ${entry.tags.join(" ")} ${entry.answer}`.toLowerCase();
    let score = 0;
    for (const token of queryTokens) {
      if (haystack.includes(token)) score += 1;
      if (entry.topic.toLowerCase().includes(token)) score += 2;
      if (entry.question.toLowerCase().includes(token)) score += 1.5;
    }
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.entry);
};

const formatBrainContext = (
  entries: Pick<IAiKnowledge, "topic" | "question" | "answer">[]
): string => {
  if (entries.length === 0) return "No custom knowledge entries added yet.";
  return entries
    .map(
      (e, idx) =>
        `[${idx + 1}] Topic: ${e.topic}\nQ: ${e.question}\nA: ${e.answer}`
    )
    .join("\n\n");
};

const resolveAcademyOwnerId = async (userId: string): Promise<Types.ObjectId> => {
  const user = await User.findById(userId)
    .select("tenantInstructorId")
    .lean();
  if (!user) throw new AppError("User not found", 404);
  return user.tenantInstructorId
    ? new Types.ObjectId(user.tenantInstructorId.toString())
    : new Types.ObjectId(userId);
};

// ==================== PUBLIC SALES AI (shikhaibd.com) ====================

export const askPublicSalesAi = async (payload: {
  name: string;
  email: string;
  phone: string;
  question: string;
  history?: AiChatHistoryMessage[];
}) => {
  const allPlatformKnowledge = await AiKnowledge.find({ scope: "platform" })
    .select("topic question answer tags")
    .sort({ updatedAt: -1 })
    .limit(100)
    .lean();

  const relevant = rankKnowledgeEntries(allPlatformKnowledge, payload.question, 8);
  const brainText = formatBrainContext(relevant);

  const systemPrompt = `You are ShikhaiBD's official AI Sales & Support Assistant on shikhaibd.com.
ShikhaiBD is Bangladesh's white-label Multi-Tenant LMS & Coaching SaaS platform for schools, madrasas, coaching centers, and online teachers — featuring instant subdomains, custom domains, SSLCommerz & EPS local BDT payments, automated PDF invoices, certificates, mobile companion app, and AI Study Tutor.

STRICT RULES:
1. Reply in the SAME language the visitor uses (natural Bengali/Bangla if they write in Bangla or Banglish, clear English if they write in English). Keep answers concise, warm, and helpful.
2. ALWAYS prioritize the "Official ShikhaiBD AI Brain" entries below as your primary source of truth.
3. If the question is not directly in the AI Brain, answer accurately using general knowledge about ShikhaiBD LMS SaaS, WITHOUT inventing fake prices, fake discounts, or unconfirmed features.
4. NEVER mention any third-party backend, AI vendor, hosting provider, or model name. Always speak as ShikhaiBD.
5. If you truly cannot answer the question confidently (e.g. custom enterprise quote, account-specific issue, or unknown policy), politely say you are forwarding their query to the ShikhaiBD support team and append the exact token [NEEDS_HUMAN] at the very end of your message.

=== Official ShikhaiBD AI Brain ===
${brainText}`;

  const result = await callAiCompletion({
    systemPrompt,
    userMessage: payload.question,
    history: payload.history,
  });

  const log = await AiQueryLog.create({
    scope: "platform",
    visitorName: payload.name.trim(),
    visitorEmail: payload.email.trim().toLowerCase(),
    visitorPhone: payload.phone.trim(),
    question: payload.question.trim(),
    aiAnswer: result.reply,
    answeredFromBrain: relevant.length > 0 && !result.needsHumanFollowUp,
    needsHumanFollowUp: result.needsHumanFollowUp,
    status: result.needsHumanFollowUp ? "unanswered" : "answered",
  });

  return {
    reply: result.reply,
    needsHumanFollowUp: result.needsHumanFollowUp,
    queryId: log._id.toString(),
  };
};

// ==================== STUDENT STUDY AI TUTOR (/portal) ====================

export const askStudentStudyAi = async (
  studentId: string,
  payload: {
    courseId?: string;
    question: string;
    imageUrl?: string;
    history?: AiChatHistoryMessage[];
  }
) => {
  // Fair-use daily rate limit per student
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [todayCount, todayImageCount] = await Promise.all([
    AiQueryLog.countDocuments({
      scope: "academy",
      userId: studentId,
      createdAt: { $gte: startOfDay },
    }),
    payload.imageUrl
      ? AiQueryLog.countDocuments({
          scope: "academy",
          userId: studentId,
          imageUrl: { $exists: true, $ne: "" },
          createdAt: { $gte: startOfDay },
        })
      : Promise.resolve(0),
  ]);

  if (todayCount >= DAILY_STUDENT_CHAT_LIMIT) {
    throw new AppError(
      `You have reached your daily limit of ${DAILY_STUDENT_CHAT_LIMIT} AI Study Tutor questions. Please try again tomorrow or contact your teacher.`,
      429
    );
  }
  if (payload.imageUrl && todayImageCount >= DAILY_STUDENT_IMAGE_LIMIT) {
    throw new AppError(
      `You have reached your daily limit of ${DAILY_STUDENT_IMAGE_LIMIT} photo questions. You can still ask text questions today!`,
      429
    );
  }

  const student = await User.findById(studentId)
    .select("name tenantInstructorId")
    .lean();
  if (!student) throw new AppError("Student not found", 404);

  let academyOwnerId: Types.ObjectId | null = student.tenantInstructorId
    ? new Types.ObjectId(student.tenantInstructorId.toString())
    : null;
  let courseTitle = "";
  let resolvedCourseId: Types.ObjectId | null = null;

  if (payload.courseId && Types.ObjectId.isValid(payload.courseId)) {
    const course = await Course.findById(payload.courseId)
      .select("_id title instructorId")
      .lean();
    if (course) {
      resolvedCourseId = new Types.ObjectId(course._id.toString());
      courseTitle = course.title;
      if (!academyOwnerId && course.instructorId) {
        academyOwnerId = new Types.ObjectId(course.instructorId.toString());
      }
    }
  } else if (!academyOwnerId) {
    const latestEnr = await Enrollment.findOne({ studentId })
      .sort({ createdAt: -1 })
      .select("instructorId")
      .lean();
    if (latestEnr?.instructorId) {
      academyOwnerId = new Types.ObjectId(latestEnr.instructorId.toString());
    }
  }

  const academyUser = academyOwnerId
    ? await User.findById(academyOwnerId).select("academyName name").lean()
    : null;
  const academyName =
    academyUser?.academyName || academyUser?.name || "your academy";

  // Fetch Teacher/Academy AI Brain (prioritize course-specific + academy-wide)
  const knowledgeQuery: Record<string, unknown> = { scope: "academy" };
  if (academyOwnerId) knowledgeQuery.instructorId = academyOwnerId;
  if (resolvedCourseId) {
    knowledgeQuery.$or = [{ courseId: resolvedCourseId }, { courseId: null }];
  }

  const academyKnowledge = academyOwnerId
    ? await AiKnowledge.find(knowledgeQuery)
        .select("topic question answer tags courseId")
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean()
    : [];

  const relevant = rankKnowledgeEntries(academyKnowledge, payload.question, 8);
  const brainText = formatBrainContext(relevant);

  const systemPrompt = `You are the official AI Study Tutor for "${academyName}"${courseTitle ? ` helping a student enrolled in "${courseTitle}"` : ""}.

STRICT RULES:
1. Reply in the SAME language the student uses (Bangla if they ask in Bangla/Banglish, English if in English). Explain step-by-step like a patient, encouraging teacher.
2. FIRST check the "Teacher's AI Brain" knowledge base below. If the student's question matches a topic/Q&A there, follow the teacher's exact explanation and method.
3. If the question is NOT in the Teacher's AI Brain, explain the academic concept clearly from your general subject knowledge (including solving/explaining problems from uploaded photos step-by-step).
4. If the question is completely outside what you can answer reliably (for example: private exam grades, batch-specific schedule not in the AI Brain, or an unreadable photo), politely tell the student: "আমি এ বিষয়ে নিশ্চিত উত্তর দিতে পারছি না — দয়া করে আপনার কোর্স টিচারের সাথে কথা বলুন।" (or the English equivalent) and append the exact token [NEEDS_HUMAN] at the very end.
5. NEVER mention any third-party AI provider or model name.

=== Teacher's AI Brain (${academyName}) ===
${brainText}`;

  const result = await callAiCompletion({
    systemPrompt,
    userMessage: payload.question,
    imageUrl: payload.imageUrl || undefined,
    history: payload.history,
  });

  const log = await AiQueryLog.create({
    scope: "academy",
    instructorId: academyOwnerId,
    courseId: resolvedCourseId,
    userId: new Types.ObjectId(studentId),
    question: payload.question.trim(),
    imageUrl: payload.imageUrl?.trim() || undefined,
    aiAnswer: result.reply,
    answeredFromBrain: relevant.length > 0 && !result.needsHumanFollowUp,
    needsHumanFollowUp: result.needsHumanFollowUp,
    status: result.needsHumanFollowUp ? "unanswered" : "answered",
  });

  return {
    reply: result.reply,
    needsHumanFollowUp: result.needsHumanFollowUp,
    remainingToday: Math.max(0, DAILY_STUDENT_CHAT_LIMIT - (todayCount + 1)),
    queryId: log._id.toString(),
  };
};

// ==================== AI BRAIN CRUD (ADMIN & ACADEMY) ====================

export const listAiKnowledge = async (
  scope: "platform" | "academy",
  actorUserId: string
) => {
  const filter: Record<string, unknown> = { scope };
  if (scope === "academy") {
    filter.instructorId = await resolveAcademyOwnerId(actorUserId);
  }
  return AiKnowledge.find(filter)
    .populate("courseId", "title slug")
    .sort({ updatedAt: -1 })
    .limit(200)
    .lean();
};

export const createAiKnowledge = async (
  scope: "platform" | "academy",
  actorUserId: string,
  payload: {
    courseId?: string;
    topic: string;
    question: string;
    answer: string;
    tags?: string[];
  }
) => {
  let instructorId: Types.ObjectId | null = null;
  let courseId: Types.ObjectId | null = null;

  if (scope === "academy") {
    instructorId = await resolveAcademyOwnerId(actorUserId);
    if (
      payload.courseId &&
      payload.courseId !== "all" &&
      Types.ObjectId.isValid(payload.courseId)
    ) {
      const course = await Course.findOne({
        _id: payload.courseId,
        instructorId,
      })
        .select("_id")
        .lean();
      if (!course) {
        throw new AppError("Selected course does not belong to your academy", 404);
      }
      courseId = new Types.ObjectId(course._id.toString());
    }
  }

  const created = await AiKnowledge.create({
    scope,
    instructorId,
    courseId,
    topic: payload.topic.trim(),
    question: payload.question.trim(),
    answer: payload.answer.trim(),
    tags: payload.tags || [],
    createdBy: new Types.ObjectId(actorUserId),
  });

  return AiKnowledge.findById(created._id)
    .populate("courseId", "title slug")
    .lean();
};

export const updateAiKnowledge = async (
  scope: "platform" | "academy",
  actorUserId: string,
  id: string,
  payload: {
    courseId?: string;
    topic?: string;
    question?: string;
    answer?: string;
    tags?: string[];
  }
) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError("Invalid knowledge entry ID", 400);
  }
  const filter: Record<string, unknown> = { _id: id, scope };
  if (scope === "academy") {
    filter.instructorId = await resolveAcademyOwnerId(actorUserId);
  }

  const doc = await AiKnowledge.findOne(filter);
  if (!doc) throw new AppError("AI Brain entry not found", 404);

  if (payload.topic !== undefined) doc.topic = payload.topic.trim();
  if (payload.question !== undefined) doc.question = payload.question.trim();
  if (payload.answer !== undefined) doc.answer = payload.answer.trim();
  if (payload.tags !== undefined) doc.tags = payload.tags;
  if (scope === "academy" && payload.courseId !== undefined) {
    doc.courseId =
      payload.courseId &&
      payload.courseId !== "all" &&
      Types.ObjectId.isValid(payload.courseId)
        ? new Types.ObjectId(payload.courseId)
        : null;
  }

  await doc.save();
  return AiKnowledge.findById(doc._id).populate("courseId", "title slug").lean();
};

export const deleteAiKnowledge = async (
  scope: "platform" | "academy",
  actorUserId: string,
  id: string
) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError("Invalid knowledge entry ID", 400);
  }
  const filter: Record<string, unknown> = { _id: id, scope };
  if (scope === "academy") {
    filter.instructorId = await resolveAcademyOwnerId(actorUserId);
  }
  const doc = await AiKnowledge.findOneAndDelete(filter);
  if (!doc) throw new AppError("AI Brain entry not found", 404);
  return { deleted: true };
};

// ==================== LEADS & UNANSWERED QUERIES ====================

export const listAiQueryLogs = async (
  scope: "platform" | "academy",
  actorUserId: string
) => {
  const filter: Record<string, unknown> = { scope };
  if (scope === "academy") {
    filter.instructorId = await resolveAcademyOwnerId(actorUserId);
  }
  return AiQueryLog.find(filter)
    .populate("userId", "name email phone")
    .populate("courseId", "title slug")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
};

export const resolveAiQueryLog = async (
  scope: "platform" | "academy",
  actorUserId: string,
  id: string
) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError("Invalid query log ID", 400);
  }
  const filter: Record<string, unknown> = { _id: id, scope };
  if (scope === "academy") {
    filter.instructorId = await resolveAcademyOwnerId(actorUserId);
  }
  const updated = await AiQueryLog.findOneAndUpdate(
    filter,
    { status: "resolved", needsHumanFollowUp: false },
    { new: true }
  ).lean();
  if (!updated) throw new AppError("Query log not found", 404);
  return updated;
};
