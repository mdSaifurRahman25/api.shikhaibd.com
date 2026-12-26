import mongoose, { Schema, model, type Document } from "mongoose";

export type ExamMode = "module_quiz" | "model_test";

export interface IExamQuestion {
  _id?: mongoose.Types.ObjectId;
  question: string;
  options: string[];
  correctOptionIndex: number;
  explanation?: string;
  topic?: string;
}

export interface IExam extends Document {
  ownerId: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  mode: ExamMode;
  title: string;
  description: string;
  category: string;
  courseId?: mongoose.Types.ObjectId;
  moduleIndex?: number;
  durationMinutes: number;
  marksPerQuestion: number;
  negativeMarking: number;
  shuffleQuestions: boolean;
  maxAttempts: number;
  isPublished: boolean;
  questions: IExamQuestion[];
  createdAt: Date;
  updatedAt: Date;
}

const examQuestionSchema = new Schema<IExamQuestion>(
  {
    question: { type: String, required: true, trim: true },
    options: {
      type: [String],
      required: true,
      validate: {
        validator: (arr: string[]) => Array.isArray(arr) && arr.length >= 2 && arr.length <= 6,
        message: "Each question must have between 2 and 6 options",
      },
    },
    correctOptionIndex: { type: Number, required: true, min: 0 },
    explanation: { type: String, trim: true, default: "" },
    topic: { type: String, trim: true, default: "" },
  },
  { _id: true }
);

const examSchema = new Schema<IExam>(
  {
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    mode: {
      type: String,
      enum: ["module_quiz", "model_test"],
      default: "model_test",
      index: true,
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    category: { type: String, trim: true, default: "General" },
    courseId: {
      type: Schema.Types.ObjectId,
      ref: "Course",
      index: true,
    },
    moduleIndex: { type: Number, min: 0 },
    durationMinutes: { type: Number, default: 20, min: 0, max: 240 },
    marksPerQuestion: { type: Number, default: 1, min: 0.5, max: 10 },
    negativeMarking: { type: Number, default: 0, min: 0, max: 2 },
    shuffleQuestions: { type: Boolean, default: true },
    maxAttempts: { type: Number, default: 1, min: 0, max: 50 },
    isPublished: { type: Boolean, default: true, index: true },
    questions: { type: [examQuestionSchema], default: [] },
  },
  { timestamps: true }
);

examSchema.index({ ownerId: 1, mode: 1, isPublished: 1, createdAt: -1 });
examSchema.index({ ownerId: 1, courseId: 1, moduleIndex: 1 });

export const Exam = model<IExam>("Exam", examSchema);
