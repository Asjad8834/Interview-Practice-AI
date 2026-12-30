const express = require("express");
const authRouter = express.Router();
const authController = require("../controllers/auth.controller");
const authMiddleware = require("../middlewares/auth.middleware");
const {
  authLimiter,
  otpResendLimiter,
} = require("../middlewares/rateLimit.middleware");

/**
 * @route POST /api/auth/register
 * @description Register a new user and send an email verification OTP
 * @access Public
 */
authRouter.post("/register", authLimiter, authController.registerUser);

/**
 * @route POST /api/auth/verify-otp
 * @description Verify a user's email address with their 6-digit OTP
 * @access Public
 */
authRouter.post("/verify-otp", authLimiter, authController.verifyOtp);

/**
 * @route POST /api/auth/resend-otp
 * @description Resend a new 6-digit email verification OTP
 * @access Public
 */
authRouter.post("/resend-otp", otpResendLimiter, authController.resendOtp);

/**
 * @route POST /api/auth/login
 * @description Login a verified user with email and password
 * @access Public
 */
authRouter.post("/login", authLimiter, authController.loginUser);

/**
 * @route POST /api/auth/forgot-password
 * @description Send a 6-digit password reset OTP to the user's email
 * @access Public
 */
authRouter.post(
  "/forgot-password",
  otpResendLimiter,
  authController.forgotPassword
);

/**
 * @route POST /api/auth/reset-password
 * @description Verify reset OTP and set a new password
 * @access Public
 */
authRouter.post("/reset-password", authLimiter, authController.resetPassword);

/**
 * @route POST /api/auth/logout
 * @description Clear token from user cookie and add token to the blacklist
 * @access Public
 */
authRouter.post("/logout", authController.logOutUser);

/**
 * @route GET /api/auth/get-me
 * @description Get the current logged-in verified user's details
 * @access Private
 */
authRouter.get("/get-me", authMiddleware.authUser, authController.getMe);

module.exports = authRouter;
