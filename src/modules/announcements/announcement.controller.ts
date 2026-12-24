import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import * as announcementService from "./announcement.service.js";

export const handleCreateAnnouncement = asyncHandler(
  async (req: Request, res: Response) => {
    const item = await announcementService.createAnnouncement(
      req.user!.id,
      req.body
    );
    return sendResponse(res, {
      statusCode: 201,
      message: "Announcement published successfully",
      data: item,
    });
  }
);

export const handleListAcademyAnnouncements = asyncHandler(
  async (req: Request, res: Response) => {
    const items = await announcementService.listAcademyAnnouncements(
      req.user!.id
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Academy announcements fetched successfully",
      data: items,
    });
  }
);

export const handleDeleteAnnouncement = asyncHandler(
  async (req: Request, res: Response) => {
    await announcementService.deleteAnnouncement(
      String(req.params.id),
      req.user!.id
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Announcement deleted successfully",
      data: { deleted: true },
    });
  }
);

export const handleListStudentAnnouncements = asyncHandler(
  async (req: Request, res: Response) => {
    const items = await announcementService.listStudentAnnouncements(
      req.user!.id
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Student announcements fetched successfully",
      data: items,
    });
  }
);
