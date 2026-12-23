import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { sendResponse } from "../../utils/apiResponse.js";
import {
  clearAuthCookie,
  setAuthCookie,
} from "../../utils/jwt.js";
import { AppError } from "../../utils/AppError.js";
import {
  getCurrentUserById,
  loginUser,
  registerUser,
  requestPasswordReset,
  resetPasswordWithOtp,
} from "./auth.service.js";
import {
  bridgeBetterAuthSessionToJwt,
  verifyGoogleIdTokenAndLogin,
} from "./google.service.js";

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
  if (!req.user) {
    throw new AppError("Authentication required", 401);
  }

  const user = await getCurrentUserById(req.user.id);

  sendResponse(res, {
    statusCode: 200,
    message: "Authenticated user fetched",
    data: { user },
  });
});

export const googleLogin = asyncHandler(async (req: Request, res: Response) => {
  const { user, token } = await verifyGoogleIdTokenAndLogin(req.body.idToken);
  setAuthCookie(res, token);

  sendResponse(res, {
    statusCode: 200,
    message: "Google login successful",
    data: { user, token },
  });
});

export const betterAuthBridge = asyncHandler(
  async (req: Request, res: Response) => {
    const { user, token } = await bridgeBetterAuthSessionToJwt(req);
    setAuthCookie(res, token);

    sendResponse(res, {
      statusCode: 200,
      message: "Google login verified via Better Auth",
      data: { user, token },
    });
  }
);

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
