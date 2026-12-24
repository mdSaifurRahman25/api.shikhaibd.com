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
  }
) => {
  const author = await User.findById(userId)
    .select("role tenantScope tenantInstructorId")
    .lean();

  let targetScope: "platform" | "tenant" = "platform";
  let tenantInstructorId = author?.tenantInstructorId;

  // Student tickets ALWAYS route to their academy's support desk, never to ShikhaiBD Super Admin
  if (author?.role === "student") {
    if (!tenantInstructorId && author.tenantScope?.startsWith("tenant:")) {
      const extractedId = author.tenantScope.slice("tenant:".length);
      if (/^[0-9a-fA-F]{24}$/.test(extractedId)) {
        tenantInstructorId = extractedId as unknown as typeof tenantInstructorId;
      }
    }
    if (tenantInstructorId) {
      targetScope = "tenant";
    }
  }

  return SupportTicket.create({
    userId,
    targetScope,
    ...(targetScope === "tenant" && tenantInstructorId
      ? { tenantInstructorId }
      : {}),
    subject: payload.subject,
    category: payload.category,
    message: payload.message,
    status: "Open",
  });
};

export const getMySupportTickets = async (userId: string) => {
  return SupportTicket.find({ userId }).sort({ createdAt: -1 }).lean();
};

/**
 * Super Admin / Platform Support Desk:
 * ONLY returns platform-level tickets opened by Academy Owners or Moderators.
 */
export const getAllSupportTickets = async () => {
  return SupportTicket.find({ targetScope: { $ne: "tenant" } })
    .populate("userId", "name email role academyName academySlug")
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
    .sort({ createdAt: -1 })
    .lean();
};

export const replyTenantSupportTicket = async (
  ticketId: string,
  actor: AuthenticatedUser,
  payload: {
    status: "Open" | "In Progress" | "Resolved";
    adminReply: string;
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

  ticket.status = payload.status;
  ticket.adminReply = payload.adminReply;
  ticket.repliedAt = new Date();
  await ticket.save();

  return ticket;
};
