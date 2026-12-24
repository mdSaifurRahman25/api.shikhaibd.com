import { Types } from "mongoose";
import { SupportTicket } from "./support.model.js";
import { User } from "../users/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type { AuthenticatedUser } from "../../types/common.types.js";

export const createSupportTicket = async (
  userId: string,
  payload: {
    subject: string;
    category: "billing" | "technical" | "custom_domain" | "general";
    message: string;
    images?: string[];
  }
) => {
  const author = await User.findById(userId)
    .select("name role tenantScope tenantInstructorId")
    .lean();

  let targetScope: "platform" | "tenant" = "platform";
  let tenantInstructorId = author?.tenantInstructorId;

  // Student tickets ALWAYS route to their academy's support desk, never to ShikhaiBD Super Admin
  if (author?.role === "student") {
    if (!tenantInstructorId && author.tenantScope?.startsWith("tenant:")) {
      const extractedId = author.tenantScope.slice("tenant:".length);
      if (/^[0-9a-fA-F]{24}$/.test(extractedId)) {
        tenantInstructorId = new Types.ObjectId(extractedId);
      }
    }
    if (tenantInstructorId) {
      targetScope = "tenant";
    }
  }

  const images = payload.images || [];

  return SupportTicket.create({
    userId,
    targetScope,
    ...(targetScope === "tenant" && tenantInstructorId
      ? { tenantInstructorId }
      : {}),
    subject: payload.subject,
    category: payload.category,
    message: payload.message,
    images,
    messages: [
      {
        senderId: new Types.ObjectId(userId),
        senderName: author?.name || "User",
        senderRole: author?.role || "student",
        message: payload.message,
        images,
        createdAt: new Date(),
      },
    ],
    status: "Open",
  });
};

export const getMySupportTickets = async (userId: string) => {
  return SupportTicket.find({ userId }).sort({ updatedAt: -1 }).lean();
};

/**
 * Ticket author follow-up reply (supports multi-turn conversation + multiple images).
 */
export const addFollowUpMessage = async (
  ticketId: string,
  actor: AuthenticatedUser,
  payload: { message: string; images?: string[] }
) => {
  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) {
    throw new AppError("Support ticket not found", 404);
  }

  if (ticket.userId.toString() !== actor.id) {
    throw new AppError(
      "You can only send follow-up replies on your own tickets",
      403
    );
  }

  const sender = await User.findById(actor.id).select("name role").lean();

  // Backfill initial message for legacy tickets created before messages[] existed
  if (!ticket.messages || ticket.messages.length === 0) {
    ticket.messages = [
      {
        senderId: ticket.userId,
        senderName: sender?.name || "User",
        senderRole: sender?.role || actor.role,
        message: ticket.message,
        images: ticket.images || [],
        createdAt: ticket.createdAt,
      },
    ];
    if (ticket.adminReply) {
      ticket.messages.push({
        senderId: ticket.userId,
        senderName: "Support Team",
        senderRole: "support",
        message: ticket.adminReply,
        images: [],
        createdAt: ticket.repliedAt || ticket.updatedAt,
      });
    }
  }

  ticket.messages.push({
    senderId: new Types.ObjectId(actor.id),
    senderName: sender?.name || "User",
    senderRole: sender?.role || actor.role,
    message: payload.message,
    images: payload.images || [],
    createdAt: new Date(),
  });

  // Re-open resolved tickets automatically when the user follows up
  if (ticket.status === "Resolved") {
    ticket.status = "Open";
  }

  await ticket.save();
  return ticket;
};

/**
 * Super Admin / Platform Support Desk:
 * ONLY returns platform-level tickets opened by Academy Owners or Moderators.
 */
export const getAllSupportTickets = async () => {
  return SupportTicket.find({ targetScope: { $ne: "tenant" } })
    .populate("userId", "name email role academyName academySlug")
    .sort({ updatedAt: -1 })
    .lean();
};

export const replySupportTicket = async (
  ticketId: string,
  actor: AuthenticatedUser,
  payload: {
    status: "Open" | "In Progress" | "Resolved";
    adminReply: string;
    images?: string[];
  }
) => {
  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) {
    throw new AppError("Support ticket not found", 404);
  }

  const replier = await User.findById(actor.id).select("name role").lean();

  if (!ticket.messages || ticket.messages.length === 0) {
    const author = await User.findById(ticket.userId).select("name role").lean();
    ticket.messages = [
      {
        senderId: ticket.userId,
        senderName: author?.name || "Academy",
        senderRole: author?.role || "instructor",
        message: ticket.message,
        images: ticket.images || [],
        createdAt: ticket.createdAt,
      },
    ];
  }

  ticket.messages.push({
    senderId: new Types.ObjectId(actor.id),
    senderName: replier?.name || "ShikhaiBD Support",
    senderRole: replier?.role || actor.role,
    message: payload.adminReply,
    images: payload.images || [],
    createdAt: new Date(),
  });

  ticket.status = payload.status;
  ticket.adminReply = payload.adminReply;
  ticket.repliedAt = new Date();
  await ticket.save();

  return ticket;
};

const resolveAcademyOwnerId = (actor: AuthenticatedUser): string =>
  actor.tenantInstructorId || actor.id;

/**
 * Academy Owner / Tenant Moderator / Tenant Support Desk:
 * Returns ONLY student tickets belonging to this specific academy.
 */
export const getTenantSupportTickets = async (actor: AuthenticatedUser) => {
  const ownerId = resolveAcademyOwnerId(actor);
  return SupportTicket.find({
    targetScope: "tenant",
    tenantInstructorId: ownerId,
  })
    .populate("userId", "name email phone role")
    .sort({ updatedAt: -1 })
    .lean();
};

export const replyTenantSupportTicket = async (
  ticketId: string,
  actor: AuthenticatedUser,
  payload: {
    status: "Open" | "In Progress" | "Resolved";
    adminReply: string;
    images?: string[];
  }
) => {
  const ownerId = resolveAcademyOwnerId(actor);
  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) {
    throw new AppError("Support ticket not found", 404);
  }

  if (
    ticket.targetScope !== "tenant" ||
    ticket.tenantInstructorId?.toString() !== ownerId
  ) {
    throw new AppError(
      "You do not have permission to reply to this support ticket",
      403
    );
  }

  const replier = await User.findById(actor.id).select("name role").lean();

  if (!ticket.messages || ticket.messages.length === 0) {
    const student = await User.findById(ticket.userId).select("name role").lean();
    ticket.messages = [
      {
        senderId: ticket.userId,
        senderName: student?.name || "Student",
        senderRole: student?.role || "student",
        message: ticket.message,
        images: ticket.images || [],
        createdAt: ticket.createdAt,
      },
    ];
  }

  ticket.messages.push({
    senderId: new Types.ObjectId(actor.id),
    senderName: replier?.name || "Academy Support",
    senderRole: replier?.role || actor.role,
    message: payload.adminReply,
    images: payload.images || [],
    createdAt: new Date(),
  });

  ticket.status = payload.status;
  ticket.adminReply = payload.adminReply;
  ticket.repliedAt = new Date();
  await ticket.save();

  return ticket;
};
