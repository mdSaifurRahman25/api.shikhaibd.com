import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import * as userService from "./user.service.js";

export const handleUpdateMyAcademy = asyncHandler(
  async (req: Request, res: Response) => {
    const academy = await userService.updateMyAcademy(req.user!.id, req.body);
    return sendResponse(res, {
      statusCode: 200,
      message: "Academy settings updated successfully",
      data: academy,
    });
  }
);

export const handleListAllUsers = asyncHandler(
  async (_req: Request, res: Response) => {
    const users = await userService.listAllUsers();
    return sendResponse(res, {
      statusCode: 200,
      message: "Users fetched successfully",
      data: users,
    });
  }
);

export const handleUpdateUserRole = asyncHandler(
  async (req: Request, res: Response) => {
    const user = await userService.updateUserRole(
      String(req.params.id),
      req.body.role,
      req.user!.id
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "User role updated successfully",
      data: user,
    });
  }
);

export const handleToggleUserBlock = asyncHandler(
  async (req: Request, res: Response) => {
    const user = await userService.toggleUserBlock(
      String(req.params.id),
      req.body.isBlocked,
      req.user!.id
    );
    return sendResponse(res, {
      statusCode: 200,
      message: req.body.isBlocked
        ? "User blocked successfully"
        : "User unblocked successfully",
      data: user,
    });
  }
);

export const handleVerifyCustomDomain = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await userService.verifyUserCustomDomain(String(req.params.id));
    return sendResponse(res, {
      statusCode: 200,
      message: "Custom domain verified successfully",
      data: result,
    });
  }
);
