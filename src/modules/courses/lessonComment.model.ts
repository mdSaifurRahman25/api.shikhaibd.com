import { Schema, model, type Document, type Types } from "mongoose";

export interface ILessonComment extends Document {
  courseId: Types.ObjectId;
  lessonId: Types.ObjectId;
  userId: Types.ObjectId;
  parentCommentId?: Types.ObjectId;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

const lessonCommentSchema = new Schema<ILessonComment>(
  {
    courseId: {
      type: Schema.Types.ObjectId,
      ref: "Course",
      required: true,
      index: true,
    },
    lessonId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    parentCommentId: {
      type: Schema.Types.ObjectId,
      ref: "LessonComment",
    },
    content: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

lessonCommentSchema.index({ courseId: 1, lessonId: 1, createdAt: -1 });

export const LessonComment = model<ILessonComment>(
  "LessonComment",
  lessonCommentSchema
);
