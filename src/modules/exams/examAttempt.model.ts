import mongoose, { Schema, model, type Document } from "mongoose";

export interface IExamSubmittedAnswer {
  questionId: string;
  selectedOptionIndex: number | null;
}

export interface IExamAttempt extends Document {
  ownerId: mongoose.Types.ObjectId;
  examId: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  status: "in_progress" | "submitted";
  startedAt: Date;
  submittedAt?: Date;
  timeTakenSeconds: number;
  answers: IExamSubmittedAnswer[];
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  rawScore: number;
  negativeDeducted: number;
  netScore: number;
  maxPossibleScore: number;
  percentage: number;
  tabSwitchCount: number;
  autoSubmitted: boolean;
  aiFeedback: string;
  createdAt: Date;
  updatedAt: Date;
}

const submittedAnswerSchema = new Schema<IExamSubmittedAnswer>(
  {
    questionId: { type: String, required: true },
    selectedOptionIndex: { type: Number, default: null },
  },
  { _id: false }
);

const examAttemptSchema = new Schema<IExamAttempt>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    examId: {
      type: Schema.Types.ObjectId,
      ref: "Exam",
      required: true,
      index: true,
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["in_progress", "submitted"],
      default: "in_progress",
      index: true,
    },
    startedAt: { type: Date, required: true, default: Date.now },
    submittedAt: { type: Date },
    timeTakenSeconds: { type: Number, default: 0, min: 0 },
    answers: { type: [submittedAnswerSchema], default: [] },
    totalQuestions: { type: Number, default: 0 },
    correctCount: { type: Number, default: 0 },
    wrongCount: { type: Number, default: 0 },
    skippedCount: { type: Number, default: 0 },
    rawScore: { type: Number, default: 0 },
    negativeDeducted: { type: Number, default: 0 },
    netScore: { type: Number, default: 0 },
    maxPossibleScore: { type: Number, default: 0 },
    percentage: { type: Number, default: 0 },
    tabSwitchCount: { type: Number, default: 0, min: 0 },
    autoSubmitted: { type: Boolean, default: false },
    aiFeedback: { type: String, default: "" },
  },
  { timestamps: true }
);

// Fast leaderboard sorting: highest netScore first, then fastest timeTakenSeconds
examAttemptSchema.index({
  ownerId: 1,
  examId: 1,
  status: 1,
  netScore: -1,
  timeTakenSeconds: 1,
});
examAttemptSchema.index({ studentId: 1, examId: 1, status: 1 });

export const ExamAttempt = model<IExamAttempt>("ExamAttempt", examAttemptSchema);
