import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import {
  clearAuthCookie,
  extractTokenFromRequest,
  setAuthCookie,
  verifyAuthToken,
} from "../../utils/jwt.js";
import { AppError } from "../../utils/AppError.js";
import {
  getCurrentUserById,
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPasswordWithOtp,
} from "./auth.service.js";

export const register = asyncHandler(async (req: Request, res: Response) => {
  const { user, token } = await registerUser(req.body);
  setAuthCookie(res, token);

  sendResponse(res, {
    statusCode: 201,
    message: "Registration successful",
    data: { user, token },
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;
  const { user, token } = await loginUser(email, password);
  setAuthCookie(res, token);

  sendResponse(res, {
    statusCode: 200,
    message: "Login successful",
    data: { user, token },
  });
});

export const logout = asyncHandler(async (_req: Request, res: Response) => {
  clearAuthCookie(res);
  sendResponse(res, {
    statusCode: 200,
    message: "Logged out successfully",
  });
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const token = extractTokenFromRequest(req);
  if (!token) {
    throw new AppError("Authentication required", 401);
  }

  const decoded = verifyAuthToken(token);
  const user = await getCurrentUserById(decoded.id);

  sendResponse(res, {
    statusCode: 200,
    message: "Authenticated user fetched",
    data: { user },
  });
});

export const forgotPassword = asyncHandler(
  async (req: Request, res: Response) => {
    const result = await requestPasswordReset(req.body.email);
    sendResponse(res, {
      statusCode: 200,
      message: result.message,
      data: result,
    });
  }
);

export const resetPassword = asyncHandler(
  async (req: Request, res: Response) => {
    const { email, otp, newPassword } = req.body;
    const result = await resetPasswordWithOtp(email, otp, newPassword);
    sendResponse(res, {
      statusCode: 200,
      message: result.message,
    });
  }
);
