import { SupportTicket } from "./support.model.js";
import { AppError } from "../../utils/AppError.js";

export const createSupportTicket = async (
  userId: string,
  payload: {
    subject: string;
    category: "billing" | "technical" | "custom_domain" | "general";
    message: string;
  }
) => {
  return SupportTicket.create({
    userId,
    subject: payload.subject,
    category: payload.category,
    message: payload.message,
    status: "Open",
  });
};

export const getMySupportTickets = async (userId: string) => {
  return SupportTicket.find({ userId }).sort({ createdAt: -1 }).lean();
};

export const getAllSupportTickets = async () => {
  return SupportTicket.find()
    .populate("userId", "name email role academyName")
    .sort({ createdAt: -1 })
    .lean();
};

export const replySupportTicket = async (
  ticketId: string,
  payload: {
    status: "Open" | "In Progress" | "Resolved";
    adminReply: string;
  }
) => {
  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) {
    throw new AppError("Support ticket not found", 404);
  }

  ticket.status = payload.status;
  ticket.adminReply = payload.adminReply;
  ticket.repliedAt = new Date();
  await ticket.save();

  return ticket;
};
