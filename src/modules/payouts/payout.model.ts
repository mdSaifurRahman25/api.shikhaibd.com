import { Schema, model, type Document, type Types } from "mongoose";

export interface IPayout extends Document {
  instructorId: Types.ObjectId;
  amountBDT: number;
  method: "bkash" | "nagad" | "bank";
  accountNumber: string;
  referenceId: string;
  notes?: string;
  paidByAdminId: Types.ObjectId;
  paidAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const payoutSchema = new Schema<IPayout>(
  {
    instructorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    amountBDT: { type: Number, required: true, min: 1 },
    method: {
      type: String,
      enum: ["bkash", "nagad", "bank"],
      required: true,
    },
    accountNumber: { type: String, required: true, trim: true },
    referenceId: { type: String, required: true, trim: true },
    notes: { type: String, trim: true },
    paidByAdminId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    paidAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true }
);

export const Payout = model<IPayout>("Payout", payoutSchema);
