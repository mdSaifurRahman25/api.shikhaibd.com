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
