import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import * as aiService from "./ai.service.js";

export const handlePublicSalesChat = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await aiService.askPublicSalesAi(req.body);
    return sendResponse(res, {
      statusCode: 200,
      message: "AI reply generated",
      data: result,
    });
  }
);

export const handleStudentStudyChat = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await aiService.askStudentStudyAi(req.user!.id, req.body);
    return sendResponse(res, {
      statusCode: 200,
      message: "AI tutor reply generated",
      data: result,
    });
  }
);

// Super Admin Platform AI Brain
export const handleAdminListKnowledge = asyncHandler(
  async (req: Request, res: Response) => {
    const items = await aiService.listAiKnowledge("platform", req.user!.id);
    return sendResponse(res, {
      statusCode: 200,
      message: "Platform AI Brain fetched",
      data: items,
    });
  }
);

export const handleAdminCreateKnowledge = asyncHandler(
  async (req: Request, res: Response) => {
    const item = await aiService.createAiKnowledge(
      "platform",
      req.user!.id,
      req.body
    );
    return sendResponse(res, {
      statusCode: 201,
      message: "AI Brain entry added",
      data: item,
    });
  }
);

export const handleAdminUpdateKnowledge = asyncHandler(
  async (req: Request, res: Response) => {
    const item = await aiService.updateAiKnowledge(
      "platform",
      req.user!.id,
      String(req.params.id),
      req.body
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "AI Brain entry updated",
      data: item,
    });
  }
);

export const handleAdminDeleteKnowledge = asyncHandler(
  async (req: Request, res: Response) => {
    await aiService.deleteAiKnowledge(
      "platform",
      req.user!.id,
      String(req.params.id)
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "AI Brain entry deleted",
      data: { deleted: true },
    });
  }
);

export const handleAdminListLeads = asyncHandler(
  async (req: Request, res: Response) => {
    const items = await aiService.listAiQueryLogs("platform", req.user!.id);
    return sendResponse(res, {
      statusCode: 200,
      message: "AI leads & queries fetched",
      data: items,
    });
  }
);

export const handleAdminResolveLead = asyncHandler(
  async (req: Request, res: Response) => {
    const item = await aiService.resolveAiQueryLog(
      "platform",
      req.user!.id,
      String(req.params.id)
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Query marked as resolved",
      data: item,
    });
  }
);

// Academy AI Brain (Owner / Teacher / Staff)
export const handleAcademyListKnowledge = asyncHandler(
  async (req: Request, res: Response) => {
    const items = await aiService.listAiKnowledge("academy", req.user!.id);
    return sendResponse(res, {
      statusCode: 200,
      message: "Academy AI Brain fetched",
      data: items,
    });
  }
);

export const handleAcademyCreateKnowledge = asyncHandler(
  async (req: Request, res: Response) => {
    const item = await aiService.createAiKnowledge(
      "academy",
      req.user!.id,
      req.body
    );
    return sendResponse(res, {
      statusCode: 201,
      message: "Academy AI Brain entry added",
      data: item,
    });
  }
);

export const handleAcademyUpdateKnowledge = asyncHandler(
  async (req: Request, res: Response) => {
    const item = await aiService.updateAiKnowledge(
      "academy",
      req.user!.id,
      String(req.params.id),
      req.body
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Academy AI Brain entry updated",
      data: item,
    });
  }
);

export const handleAcademyDeleteKnowledge = asyncHandler(
  async (req: Request, res: Response) => {
    await aiService.deleteAiKnowledge(
      "academy",
      req.user!.id,
      String(req.params.id)
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Academy AI Brain entry deleted",
      data: { deleted: true },
    });
  }
);

export const handleAcademyListQueries = asyncHandler(
  async (req: Request, res: Response) => {
    const items = await aiService.listAiQueryLogs("academy", req.user!.id);
    return sendResponse(res, {
      statusCode: 200,
      message: "Student AI queries fetched",
      data: items,
    });
  }
);

export const handleAcademyResolveQuery = asyncHandler(
  async (req: Request, res: Response) => {
    const item = await aiService.resolveAiQueryLog(
      "academy",
      req.user!.id,
      String(req.params.id)
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Student query marked as resolved",
      data: item,
    });
  }
);
