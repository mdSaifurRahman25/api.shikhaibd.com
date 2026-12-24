import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import * as supportService from "./support.service.js";

export const createTicket = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await supportService.createSupportTicket(
    req.user!.id,
    req.body
  );
  return sendResponse(res, {
    statusCode: 201,
    message: "Support ticket submitted successfully",
    data: ticket,
  });
});

export const getMyTickets = asyncHandler(async (req: Request, res: Response) => {
  const tickets = await supportService.getMySupportTickets(req.user!.id);
  return sendResponse(res, {
    statusCode: 200,
    message: "Your support tickets fetched successfully",
    data: tickets,
  });
});

export const getAllTickets = asyncHandler(async (_req: Request, res: Response) => {
  const tickets = await supportService.getAllSupportTickets();
  return sendResponse(res, {
    statusCode: 200,
    message: "All support tickets fetched successfully",
    data: tickets,
  });
});

export const replyTicket = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await supportService.replySupportTicket(
    String(req.params.id),
    req.user!,
    req.body
  );
  return sendResponse(res, {
    statusCode: 200,
    message: "Support ticket updated successfully",
    data: ticket,
  });
});

export const addFollowUp = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await supportService.addFollowUpMessage(
    String(req.params.id),
    req.user!,
    req.body
  );
  return sendResponse(res, {
    statusCode: 200,
    message: "Follow-up reply sent successfully",
    data: ticket,
  });
});

export const getAcademyTickets = asyncHandler(
  async (req: Request, res: Response) => {
    const tickets = await supportService.getTenantSupportTickets(req.user!);
    return sendResponse(res, {
      statusCode: 200,
      message: "Academy student support tickets fetched successfully",
      data: tickets,
    });
  }
);

export const replyAcademyTicket = asyncHandler(
  async (req: Request, res: Response) => {
    const ticket = await supportService.replyTenantSupportTicket(
      String(req.params.id),
      req.user!,
      req.body
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Student support ticket updated successfully",
      data: ticket,
    });
  }
);
