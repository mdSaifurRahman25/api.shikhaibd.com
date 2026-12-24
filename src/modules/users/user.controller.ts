import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import * as userService from "./user.service.js";

export const handleCheckAcademySlug = asyncHandler(
  async (req: Request, res: Response) => {
    const slug = String(req.query.slug || "");
    const result = await userService.checkAcademySlugAvailability(
      slug,
      req.user?.id
    );
    return sendResponse(res, {
      statusCode: 200,
      message: result.available
        ? "Subdomain is available"
        : "Subdomain is unavailable",
      data: result,
    });
  }
);

export const handleUpdateMyProfile = asyncHandler(
  async (req: Request, res: Response) => {
    const profile = await userService.updateMyProfile(req.user!.id, req.body);
    return sendResponse(res, {
      statusCode: 200,
      message: "Profile updated successfully",
      data: profile,
    });
  }
);

export const handleChangeMyPassword = asyncHandler(
  async (req: Request, res: Response) => {
    await userService.changeMyPassword(req.user!.id, req.body);
    return sendResponse(res, {
      statusCode: 200,
      message: "Password updated successfully",
      data: { updated: true },
    });
  }
);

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

export const handleCreatePlatformStaff = asyncHandler(
  async (req: Request, res: Response) => {
    const staff = await userService.createPlatformStaff(req.body);
    return sendResponse(res, {
      statusCode: 201,
      message: `Platform ${req.body.role} created successfully`,
      data: staff,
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

export const handleListMyTeam = asyncHandler(
  async (req: Request, res: Response) => {
    const team = await userService.listMyTeamMembers(req.user!.id);
    return sendResponse(res, {
      statusCode: 200,
      message: "Academy team members fetched successfully",
      data: team,
    });
  }
);

export const handleCreateMyTeamMember = asyncHandler(
  async (req: Request, res: Response) => {
    const member = await userService.createMyTeamMember(req.user!.id, req.body);
    return sendResponse(res, {
      statusCode: 201,
      message: "Team member added successfully",
      data: member,
    });
  }
);

export const handleUpdateMyTeamMember = asyncHandler(
  async (req: Request, res: Response) => {
    const member = await userService.updateMyTeamMember(
      req.user!.id,
      String(req.params.memberId),
      req.body
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Team member updated successfully",
      data: member,
    });
  }
);

export const handleDeleteMyTeamMember = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await userService.deleteMyTeamMember(
      req.user!.id,
      String(req.params.memberId)
    );
    return sendResponse(res, {
      statusCode: 200,
      message: "Team member removed successfully",
      data: result,
    });
  }
);
