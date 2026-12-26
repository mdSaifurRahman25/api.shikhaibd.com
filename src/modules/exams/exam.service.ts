import mongoose from "mongoose";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";
import { Course } from "../courses/course.model.js";
import { Enrollment } from "../enrollments/enrollment.model.js";
import { User } from "../users/user.model.js";
import { Exam, type ExamMode, type IExamQuestion } from "./exam.model.js";
import { ExamAttempt } from "./examAttempt.model.js";

interface AuthActor {
  id: string;
  role: string;
  tenantInstructorId?: string;
}

const assertValidObjectId = (id: string, label = "ID"): void => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`Invalid ${label}`, 400);
  }
};

const resolveManagerOwnerId = async (
  actor: AuthActor
): Promise<mongoose.Types.ObjectId> => {
  // Always check tenantInstructorId FIRST so Academy Staff Teachers
  // (who also have role="instructor") resolve to their Academy Owner's workspace!
  if (actor.tenantInstructorId && mongoose.Types.ObjectId.isValid(actor.tenantInstructorId)) {
    return new mongoose.Types.ObjectId(actor.tenantInstructorId);
  }
  const user = await User.findById(actor.id)
    .select("tenantInstructorId role")
    .lean();
  if (user?.tenantInstructorId) {
    return new mongoose.Types.ObjectId(user.tenantInstructorId);
  }
  if (actor.role === "instructor" || actor.role === "admin") {
    return new mongoose.Types.ObjectId(actor.id);
  }
  throw new AppError("Unable to resolve academy workspace for this staff account", 403);
};

const resolveStudentContext = async (
  studentId: string
): Promise<{
  ownerIds: mongoose.Types.ObjectId[];
  enrolledCourseIds: Set<string>;
}> => {
  const user = await User.findById(studentId)
    .select("tenantInstructorId")
    .lean();
  const ownerIdSet = new Set<string>();
  const enrolledCourseIds = new Set<string>();
  if (user?.tenantInstructorId) {
    ownerIdSet.add(String(user.tenantInstructorId));
  }
  const enrollments = await Enrollment.find({
    studentId,
    status: { $in: ["Paid", "Approved", "Completed"] },
  })
    .select("instructorId courseId")
    .lean();
  for (const enr of enrollments) {
    if (enr.instructorId) ownerIdSet.add(String(enr.instructorId));
    if (enr.courseId) enrolledCourseIds.add(String(enr.courseId));
  }
  return {
    ownerIds: Array.from(ownerIdSet).map((id) => new mongoose.Types.ObjectId(id)),
    enrolledCourseIds,
  };
};

const shuffleArray = <T>(items: T[]): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const generateAiExamFeedback = async (params: {
  examTitle: string;
  mode: ExamMode;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  netScore: number;
  maxPossibleScore: number;
  negativeDeducted: number;
  wrongTopics: string[];
}): Promise<string> => {
  const pct =
    params.maxPossibleScore > 0
      ? Math.round((Math.max(0, params.netScore) / params.maxPossibleScore) * 100)
      : 0;

  const fallbackFeedback = () => {
    const topicHint =
      params.wrongTopics.length > 0
        ? ` বিশেষ করে "${params.wrongTopics.slice(0, 3).join(", ")}" টপিকগুলো আরেকবার রিভিশন দাও।`
        : "";
    if (pct >= 80) {
      return `অসাধারণ পারফরম্যান্স! তুমি ${params.netScore}/${params.maxPossibleScore} (${pct}%) পেয়েছ। ধারাবাহিকতা ধরে রাখো এবং সময় ব্যবস্থাপনা আরও শাণিত করো।${topicHint}`;
    }
    if (pct >= 50) {
      return `ভালো চেষ্টা! তুমি ${params.netScore}/${params.maxPossibleScore} (${pct}%) পেয়েছ।${
        params.negativeDeducted > 0
          ? ` নেগেটিভ মার্কিংয়ে ${params.negativeDeducted} নম্বর কাটা গেছে — নিশ্চিত না হলে অনুমান করে দাগানো এড়িয়ে চলো।`
          : ""
      }${topicHint}`;
    }
    return `হতাশ হওয়ার কিছু নেই — প্রতিটি পরীক্ষা শেখার সুযোগ! তুমি ${params.netScore}/${params.maxPossibleScore} (${pct}%) পেয়েছ। ভুল প্রশ্নগুলোর ব্যাখ্যা মনোযোগ দিয়ে পড়ো এবং আবার অনুশীলন করো।${topicHint}`;
  };

  if (!env.OPENROUTER_API_KEY) {
    return fallbackFeedback();
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const prompt = [
      `Exam: ${params.examTitle} (${params.mode === "model_test" ? "Competitive Model Test" : "Module Quiz"})`,
      `Result: ${params.correctCount} correct, ${params.wrongCount} wrong, ${params.skippedCount} skipped. Net score: ${params.netScore}/${params.maxPossibleScore} (${pct}%). Negative deducted: ${params.negativeDeducted}.`,
      params.wrongTopics.length > 0
        ? `Weak topics: ${params.wrongTopics.slice(0, 5).join(", ")}`
        : "",
      "Write a concise, encouraging 2-3 sentence study suggestion in natural Bengali (no markdown asterisks).",
    ]
      .filter(Boolean)
      .join("\n");

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.OPENROUTER_TEXT_MODEL,
        max_tokens: 180,
        temperature: 0.5,
        messages: [
          {
            role: "system",
            content:
              "You are ShikhaiBD AI Performance Coach. Give concise, encouraging, actionable 2-3 sentence Bangla exam feedback without markdown symbols.",
          },
          { role: "user", content: prompt },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return fallbackFeedback();
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    return text ? text.replace(/\*\*/g, "") : fallbackFeedback();
  } catch {
    return fallbackFeedback();
  }
};

// ---------------------------------------------------------------------------
// OWNER / STAFF MANAGEMENT SERVICES
// ---------------------------------------------------------------------------

export const listManagerExams = async (actor: AuthActor) => {
  const ownerId = await resolveManagerOwnerId(actor);
  const exams = await Exam.find({ ownerId })
    .populate("courseId", "title slug")
    .sort({ createdAt: -1 })
    .lean();

  const examIds = exams.map((e) => e._id);
  const attemptCounts = await ExamAttempt.aggregate<{
    _id: mongoose.Types.ObjectId;
    attempts: number;
    avgScore: number;
  }>([
    { $match: { ownerId, examId: { $in: examIds }, status: "submitted" } },
    {
      $group: {
        _id: "$examId",
        attempts: { $sum: 1 },
        avgScore: { $avg: "$netScore" },
      },
    },
  ]);

  const statsMap = new Map(
    attemptCounts.map((row) => [
      String(row._id),
      { attempts: row.attempts, avgScore: Number((row.avgScore || 0).toFixed(2)) },
    ])
  );

  return exams.map((exam) => {
    const stat = statsMap.get(String(exam._id));
    return {
      ...exam,
      questionCount: exam.questions?.length || 0,
      attemptCount: stat?.attempts || 0,
      averageScore: stat?.avgScore || 0,
    };
  });
};

export const createManagerExam = async (
  actor: AuthActor,
  payload: {
    mode: ExamMode;
    title: string;
    description?: string;
    category?: string;
    courseId?: string;
    moduleIndex?: number;
    durationMinutes: number;
    marksPerQuestion: number;
    negativeMarking: number;
    shuffleQuestions: boolean;
    maxAttempts: number;
    isPublished: boolean;
    questions: IExamQuestion[];
  }
) => {
  const ownerId = await resolveManagerOwnerId(actor);

  for (const q of payload.questions) {
    if (q.correctOptionIndex >= q.options.length) {
      throw new AppError(
        `Invalid correctOptionIndex for question "${q.question.slice(0, 40)}"`,
        400
      );
    }
  }

  let resolvedCourseId: mongoose.Types.ObjectId | undefined;
  if (payload.courseId) {
    const course = await Course.findOne({
      _id: payload.courseId,
      instructorId: ownerId,
    })
      .select("_id")
      .lean();
    if (!course) {
      throw new AppError("Selected course does not belong to your academy", 404);
    }
    resolvedCourseId = new mongoose.Types.ObjectId(course._id);
  }

  const created = await Exam.create({
    ownerId,
    createdBy: new mongoose.Types.ObjectId(actor.id),
    mode: payload.mode,
    title: payload.title,
    description: payload.description || "",
    category: payload.category || "General",
    courseId: resolvedCourseId,
    moduleIndex:
      payload.mode === "module_quiz" ? payload.moduleIndex ?? 0 : undefined,
    durationMinutes:
      payload.mode === "module_quiz" ? 0 : Math.max(1, payload.durationMinutes),
    marksPerQuestion: payload.marksPerQuestion,
    negativeMarking:
      payload.mode === "module_quiz" ? 0 : payload.negativeMarking,
    shuffleQuestions: payload.shuffleQuestions,
    maxAttempts: payload.mode === "module_quiz" ? 0 : payload.maxAttempts,
    isPublished: payload.isPublished,
    questions: payload.questions,
  });

  return created.toObject();
};

export const updateManagerExam = async (
  actor: AuthActor,
  examId: string,
  payload: Record<string, unknown>
) => {
  assertValidObjectId(examId, "exam ID");
  const ownerId = await resolveManagerOwnerId(actor);
  const next = { ...payload };

  // Validate courseId ownership if provided
  if (next.courseId === "") {
    delete next.courseId;
  } else if (typeof next.courseId === "string" && next.courseId.trim()) {
    assertValidObjectId(next.courseId, "courseId");
    const course = await Course.findOne({
      _id: next.courseId,
      instructorId: ownerId,
    })
      .select("_id")
      .lean();
    if (!course) {
      throw new AppError("Selected course does not belong to your academy", 404);
    }
    next.courseId = new mongoose.Types.ObjectId(course._id);
  }

  // Validate question correctOptionIndex bounds if questions are being updated
  if (Array.isArray(next.questions)) {
    for (const q of next.questions as IExamQuestion[]) {
      if (
        !Array.isArray(q.options) ||
        q.correctOptionIndex < 0 ||
        q.correctOptionIndex >= q.options.length
      ) {
        throw new AppError(
          `Invalid correctOptionIndex for question "${String(q.question || "").slice(0, 40)}"`,
          400
        );
      }
    }
  }

  // Never allow client payload to override tenant ownership
  delete next.ownerId;
  delete next.createdBy;

  const updated = await Exam.findOneAndUpdate(
    { _id: examId, ownerId },
    { $set: next },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError("Exam not found in your academy", 404);
  }
  return updated;
};

export const deleteManagerExam = async (actor: AuthActor, examId: string) => {
  assertValidObjectId(examId, "exam ID");
  const ownerId = await resolveManagerOwnerId(actor);
  const deleted = await Exam.findOneAndDelete({ _id: examId, ownerId }).lean();
  if (!deleted) {
    throw new AppError("Exam not found in your academy", 404);
  }
  await ExamAttempt.deleteMany({ examId: deleted._id, ownerId });
  return { deletedId: String(deleted._id) };
};

export const getExamLeaderboard = async (
  examId: string,
  ownerId: mongoose.Types.ObjectId,
  limit = 25,
  includePrivateFields = false
) => {
  assertValidObjectId(examId, "exam ID");
  // Best submitted attempt per student (highest netScore, fastest timeTakenSeconds)
  const rows = await ExamAttempt.aggregate<{
    _id: mongoose.Types.ObjectId;
    bestNetScore: number;
    maxPossibleScore: number;
    bestPercentage: number;
    timeTakenSeconds: number;
    correctCount: number;
    wrongCount: number;
    submittedAt: Date;
    tabSwitchCount: number;
    studentName: string;
    studentEmail: string;
  }>([
    {
      $match: {
        ownerId,
        examId: new mongoose.Types.ObjectId(examId),
        status: "submitted",
      },
    },
    { $sort: { netScore: -1, timeTakenSeconds: 1, submittedAt: 1 } },
    {
      $group: {
        _id: "$studentId",
        bestNetScore: { $first: "$netScore" },
        maxPossibleScore: { $first: "$maxPossibleScore" },
        bestPercentage: { $first: "$percentage" },
        timeTakenSeconds: { $first: "$timeTakenSeconds" },
        correctCount: { $first: "$correctCount" },
        wrongCount: { $first: "$wrongCount" },
        submittedAt: { $first: "$submittedAt" },
        tabSwitchCount: { $first: "$tabSwitchCount" },
      },
    },
    { $sort: { bestNetScore: -1, timeTakenSeconds: 1, submittedAt: 1 } },
    { $limit: limit },
    {
      $lookup: {
        from: "users",
        localField: "_id",
        foreignField: "_id",
        as: "student",
      },
    },
    { $unwind: { path: "$student", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 1,
        bestNetScore: 1,
        maxPossibleScore: 1,
        bestPercentage: 1,
        timeTakenSeconds: 1,
        correctCount: 1,
        wrongCount: 1,
        submittedAt: 1,
        tabSwitchCount: 1,
        studentName: { $ifNull: ["$student.name", "Student"] },
        studentEmail: { $ifNull: ["$student.email", ""] },
      },
    },
  ]);

  return rows.map((row, idx) => ({
    rank: idx + 1,
    studentId: String(row._id),
    studentName: row.studentName,
    ...(includePrivateFields
      ? {
          studentEmail: row.studentEmail,
          tabSwitchCount: row.tabSwitchCount,
        }
      : {}),
    netScore: row.bestNetScore,
    maxPossibleScore: row.maxPossibleScore,
    percentage: row.bestPercentage,
    timeTakenSeconds: row.timeTakenSeconds,
    correctCount: row.correctCount,
    wrongCount: row.wrongCount,
    submittedAt: row.submittedAt,
  }));
};

export const getManagerExamLeaderboard = async (
  actor: AuthActor,
  examId: string
) => {
  assertValidObjectId(examId, "exam ID");
  const ownerId = await resolveManagerOwnerId(actor);
  const exam = await Exam.findOne({ _id: examId, ownerId })
    .select("title mode durationMinutes marksPerQuestion negativeMarking")
    .lean();
  if (!exam) {
    throw new AppError("Exam not found in your academy", 404);
  }
  const leaderboard = await getExamLeaderboard(examId, ownerId, 50, true);
  return { exam, leaderboard };
};

// ---------------------------------------------------------------------------
// STUDENT EXAM & QUIZ SERVICES
// ---------------------------------------------------------------------------

export const listStudentExams = async (
  studentId: string,
  filters?: { mode?: ExamMode; courseId?: string }
) => {
  const { ownerIds, enrolledCourseIds } = await resolveStudentContext(studentId);
  if (ownerIds.length === 0) return [];

  const query: Record<string, unknown> = {
    ownerId: { $in: ownerIds },
    isPublished: true,
  };
  if (filters?.mode) query.mode = filters.mode;
  if (filters?.courseId && mongoose.Types.ObjectId.isValid(filters.courseId)) {
    query.courseId = new mongoose.Types.ObjectId(filters.courseId);
  }

  const rawExams = await Exam.find(query)
    .select("-questions.correctOptionIndex -questions.explanation")
    .populate("courseId", "title slug")
    .sort({ createdAt: -1 })
    .lean();

  // Enforce paid-course enrollment lock for course-attached module quizzes
  const exams = rawExams.filter((e) => {
    if (e.mode === "module_quiz" && e.courseId) {
      const cid =
        typeof e.courseId === "object" && "_id" in e.courseId
          ? String(e.courseId._id)
          : String(e.courseId);
      return enrolledCourseIds.has(cid);
    }
    return true;
  });

  const examIds = exams.map((e) => e._id);
  const myAttempts = await ExamAttempt.find({
    studentId,
    examId: { $in: examIds },
    status: "submitted",
  })
    .sort({ netScore: -1, submittedAt: -1 })
    .lean();

  const attemptMap = new Map<
    string,
    { count: number; bestScore: number; bestPercentage: number; lastAttemptId: string }
  >();
  for (const att of myAttempts) {
    const key = String(att.examId);
    const existing = attemptMap.get(key);
    if (!existing) {
      attemptMap.set(key, {
        count: 1,
        bestScore: att.netScore,
        bestPercentage: att.percentage,
        lastAttemptId: String(att._id),
      });
    } else {
      existing.count += 1;
      if (att.netScore > existing.bestScore) {
        existing.bestScore = att.netScore;
        existing.bestPercentage = att.percentage;
      }
    }
  }

  return exams.map((e) => {
    const my = attemptMap.get(String(e._id));
    return {
      _id: String(e._id),
      mode: e.mode,
      title: e.title,
      description: e.description,
      category: e.category,
      courseId: e.courseId,
      moduleIndex: e.moduleIndex,
      durationMinutes: e.durationMinutes,
      marksPerQuestion: e.marksPerQuestion,
      negativeMarking: e.negativeMarking,
      maxAttempts: e.maxAttempts,
      questionCount: e.questions?.length || 0,
      myAttemptCount: my?.count || 0,
      myBestScore: my?.bestScore ?? null,
      myBestPercentage: my?.bestPercentage ?? null,
    };
  });
};

export const startStudentExamAttempt = async (
  studentId: string,
  examId: string
) => {
  assertValidObjectId(examId, "exam ID");
  const { ownerIds, enrolledCourseIds } = await resolveStudentContext(studentId);
  const exam = await Exam.findOne({
    _id: examId,
    ownerId: { $in: ownerIds },
    isPublished: true,
  }).lean();

  if (!exam) {
    throw new AppError("Exam not found or not accessible in your academy", 404);
  }

  if (
    exam.mode === "module_quiz" &&
    exam.courseId &&
    !enrolledCourseIds.has(String(exam.courseId))
  ) {
    throw new AppError(
      "Enroll in this course to unlock its module quizzes",
      403
    );
  }

  if (exam.maxAttempts > 0) {
    const submittedCount = await ExamAttempt.countDocuments({
      examId: exam._id,
      studentId,
      status: "submitted",
    });
    if (submittedCount >= exam.maxAttempts) {
      throw new AppError(
        `Maximum attempt limit (${exam.maxAttempts}) reached for this exam`,
        400
      );
    }
  }

  // Reuse active in-progress attempt if present (prevents timer reset by refreshing!)
  let attempt = await ExamAttempt.findOne({
    examId: exam._id,
    studentId,
    status: "in_progress",
  });

  if (!attempt) {
    attempt = await ExamAttempt.create({
      ownerId: exam.ownerId,
      examId: exam._id,
      studentId: new mongoose.Types.ObjectId(studentId),
      status: "in_progress",
      startedAt: new Date(),
      totalQuestions: exam.questions.length,
    });
  }

  const elapsedSeconds = Math.max(
    0,
    Math.floor((Date.now() - attempt.startedAt.getTime()) / 1000)
  );
  const totalSeconds =
    exam.durationMinutes > 0 ? exam.durationMinutes * 60 : 0;
  const remainingSeconds =
    totalSeconds > 0 ? Math.max(0, totalSeconds - elapsedSeconds) : 0;

  // Strip correctOptionIndex & explanation completely before sending to client!
  const safeQuestions = exam.questions.map((q) => ({
    _id: String(q._id),
    question: q.question,
    options: q.options,
    topic: q.topic || "",
  }));

  return {
    attemptId: String(attempt._id),
    startedAt: attempt.startedAt,
    remainingSeconds,
    exam: {
      _id: String(exam._id),
      mode: exam.mode,
      title: exam.title,
      description: exam.description,
      category: exam.category,
      durationMinutes: exam.durationMinutes,
      marksPerQuestion: exam.marksPerQuestion,
      negativeMarking: exam.negativeMarking,
      maxAttempts: exam.maxAttempts,
      questions: exam.shuffleQuestions ? shuffleArray(safeQuestions) : safeQuestions,
    },
  };
};

export const submitStudentExamAttempt = async (
  studentId: string,
  examId: string,
  payload: {
    attemptId?: string;
    answers: Array<{ questionId: string; selectedOptionIndex: number | null }>;
    tabSwitchCount?: number;
    autoSubmitted?: boolean;
  }
) => {
  assertValidObjectId(examId, "exam ID");
  if (payload.attemptId) {
    assertValidObjectId(payload.attemptId, "attemptId");
  }
  const { ownerIds, enrolledCourseIds } = await resolveStudentContext(studentId);
  const exam = await Exam.findOne({
    _id: examId,
    ownerId: { $in: ownerIds },
    isPublished: true,
  }).lean();

  if (!exam) {
    throw new AppError("Exam not found", 404);
  }
  if (
    exam.mode === "module_quiz" &&
    exam.courseId &&
    !enrolledCourseIds.has(String(exam.courseId))
  ) {
    throw new AppError("Enroll in this course to submit its module quizzes", 403);
  }

  const attempt = payload.attemptId
    ? await ExamAttempt.findOne({
        _id: payload.attemptId,
        examId: exam._id,
        studentId,
      })
    : await ExamAttempt.findOne({
        examId: exam._id,
        studentId,
        status: "in_progress",
      });

  if (!attempt) {
    throw new AppError("Active exam session not found", 404);
  }
  if (attempt.status === "submitted") {
    throw new AppError("This exam attempt has already been submitted", 400);
  }

  const answerMap = new Map<string, number | null>();
  for (const a of payload.answers) {
    answerMap.set(a.questionId, a.selectedOptionIndex);
  }

  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;
  const wrongTopics: string[] = [];

  const review = exam.questions.map((q) => {
    const qId = String(q._id);
    const selected = answerMap.has(qId) ? answerMap.get(qId)! : null;
    let status: "correct" | "wrong" | "skipped" = "skipped";

    if (selected === null || selected === undefined) {
      skippedCount += 1;
    } else if (selected === q.correctOptionIndex) {
      correctCount += 1;
      status = "correct";
    } else {
      wrongCount += 1;
      status = "wrong";
      if (q.topic) wrongTopics.push(q.topic);
    }

    return {
      questionId: qId,
      question: q.question,
      options: q.options,
      selectedOptionIndex: selected,
      correctOptionIndex: q.correctOptionIndex,
      explanation: q.explanation || "",
      topic: q.topic || "",
      status,
    };
  });

  const rawScore = Number((correctCount * exam.marksPerQuestion).toFixed(2));
  const negativeDeducted = Number(
    (wrongCount * exam.negativeMarking).toFixed(2)
  );
  const netScore = Number((rawScore - negativeDeducted).toFixed(2));
  const maxPossibleScore = Number(
    (exam.questions.length * exam.marksPerQuestion).toFixed(2)
  );
  const percentage =
    maxPossibleScore > 0
      ? Math.max(0, Math.round((netScore / maxPossibleScore) * 100))
      : 0;

  const submittedAt = new Date();
  const rawElapsedSeconds = Math.max(
    1,
    Math.floor((submittedAt.getTime() - attempt.startedAt.getTime()) / 1000)
  );

  // Server-side anti-cheat time-limit enforcement (60s network grace window)
  const maxAllowedSeconds =
    exam.durationMinutes > 0 ? exam.durationMinutes * 60 : 0;
  const exceededGrace =
    maxAllowedSeconds > 0 && rawElapsedSeconds > maxAllowedSeconds + 60;
  const timeTakenSeconds =
    maxAllowedSeconds > 0
      ? Math.min(rawElapsedSeconds, maxAllowedSeconds)
      : rawElapsedSeconds;
  const effectiveAutoSubmitted = Boolean(payload.autoSubmitted) || exceededGrace;

  const aiFeedback = await generateAiExamFeedback({
    examTitle: exam.title,
    mode: exam.mode,
    correctCount,
    wrongCount,
    skippedCount,
    netScore,
    maxPossibleScore,
    negativeDeducted,
    wrongTopics: Array.from(new Set(wrongTopics)),
  });

  attempt.status = "submitted";
  attempt.submittedAt = submittedAt;
  attempt.timeTakenSeconds = timeTakenSeconds;
  attempt.answers = payload.answers;
  attempt.totalQuestions = exam.questions.length;
  attempt.correctCount = correctCount;
  attempt.wrongCount = wrongCount;
  attempt.skippedCount = skippedCount;
  attempt.rawScore = rawScore;
  attempt.negativeDeducted = negativeDeducted;
  attempt.netScore = netScore;
  attempt.maxPossibleScore = maxPossibleScore;
  attempt.percentage = percentage;
  attempt.tabSwitchCount = payload.tabSwitchCount || 0;
  attempt.autoSubmitted = effectiveAutoSubmitted;
  attempt.aiFeedback = aiFeedback;
  await attempt.save();

  const leaderboard =
    exam.mode === "model_test"
      ? await getExamLeaderboard(String(exam._id), exam.ownerId, 20, false)
      : [];
  const myRankRow = leaderboard.find((r) => r.studentId === studentId);

  return {
    attemptId: String(attempt._id),
    examTitle: exam.title,
    mode: exam.mode,
    totalQuestions: exam.questions.length,
    correctCount,
    wrongCount,
    skippedCount,
    rawScore,
    negativeDeducted,
    netScore,
    maxPossibleScore,
    percentage,
    timeTakenSeconds,
    tabSwitchCount: attempt.tabSwitchCount,
    autoSubmitted: attempt.autoSubmitted,
    aiFeedback,
    myRank: myRankRow?.rank ?? null,
    totalExaminees: leaderboard.length,
    leaderboard,
    review,
  };
};

export const getStudentExamLeaderboard = async (
  studentId: string,
  examId: string
) => {
  assertValidObjectId(examId, "exam ID");
  const { ownerIds } = await resolveStudentContext(studentId);
  const exam = await Exam.findOne({
    _id: examId,
    ownerId: { $in: ownerIds },
    isPublished: true,
  })
    .select("title mode ownerId")
    .lean();
  if (!exam) {
    throw new AppError("Exam not found", 404);
  }
  const leaderboard = await getExamLeaderboard(
    String(exam._id),
    exam.ownerId,
    25,
    false
  );
  return { exam: { _id: String(exam._id), title: exam.title, mode: exam.mode }, leaderboard };
};
