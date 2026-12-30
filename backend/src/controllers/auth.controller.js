const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");

const userModel = require("../models/user.model");
const tokenBlackListModel = require("../models/tokenBlackList.model");
const {
  sendVerificationOtpEmail,
  sendPasswordResetOtpEmail,
  sendWelcomeEmail,
} = require("../services/email.service");

const OTP_EXPIRY_MINUTES = 10;
const OTP_EXPIRY_MS = OTP_EXPIRY_MINUTES * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const generateOtp = () => crypto.randomInt(100000, 1000000).toString();

const hashOtp = (otp) =>
  crypto.createHash("sha256").update(String(otp)).digest("hex");

const isOtpMatch = (otp, storedHash) => {
  if (!storedHash) return false;
  const candidateBuf = Buffer.from(hashOtp(otp), "hex");
  const storedBuf = Buffer.from(storedHash, "hex");
  if (candidateBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(candidateBuf, storedBuf);
};

const formatUser = (user) => ({
  id: user._id,
  username: user.username,
  email: user.email,
  isVerified: Boolean(user.isVerified),
});

const issueSession = (res, user) => {
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
    expiresIn: "1d",
  });

  res.cookie("token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "None" : "Lax",
    path: "/",
    maxAge: 24 * 60 * 60 * 1000,
  });

  return token;
};

/**
 * @name registerUser
 * @description Register a new unverified user and email a 6-digit verification OTP
 * @access Public
 */
async function registerUser(req, res) {
  try {
    const username =
      typeof req.body.username === "string" ? req.body.username.trim() : "";
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof req.body.password === "string" ? req.body.password : "";

    if (!username || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    if (username.length < 3 || username.length > 30) {
      return res.status(400).json({
        success: false,
        message: "Username must be between 3 and 30 characters",
      });
    }

    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters long",
      });
    }

    const existingUser = await userModel.findOne({
      $or: [{ username }, { email }],
    });

    if (existingUser) {
      if (existingUser.email === email && !existingUser.isVerified) {
        return res.status(409).json({
          success: false,
          requiresVerification: true,
          email: existingUser.email,
          message:
            "An account with this email already exists and is pending verification. Please enter your OTP or request a new code.",
        });
      }

      const conflictField =
        existingUser.email === email
          ? "An account with this email already exists"
          : "Username is already taken";

      return res.status(409).json({
        success: false,
        message: conflictField,
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const otp = generateOtp();
    const now = new Date();

    const user = await userModel.create({
      username,
      email,
      password: passwordHash,
      isVerified: false,
      verificationOtp: hashOtp(otp),
      verificationOtpExpiresAt: new Date(now.getTime() + OTP_EXPIRY_MS),
      verificationOtpLastSentAt: now,
      verificationOtpAttempts: 0,
    });

    try {
      await sendVerificationOtpEmail({
        email: user.email,
        username: user.username,
        otp,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
      });
    } catch (emailError) {
      await userModel.deleteOne({ _id: user._id });
      console.error("Failed to send verification OTP email:", emailError);

      return res.status(500).json({
        success: false,
        message: "Failed to send verification email. Please try again.",
      });
    }

    return res.status(201).json({
      success: true,
      requiresVerification: true,
      email: user.email,
      message:
        "Account created! We sent a 6-digit verification code to your email.",
    });
  } catch (error) {
    if (error?.code === 11000) {
      const duplicateField = error.keyPattern?.email
        ? "An account with this email already exists"
        : "Username is already taken";
      return res.status(409).json({
        success: false,
        message: duplicateField,
      });
    }

    console.error("Register error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

/**
 * @name verifyOtp
 * @description Verify a user's email with the 6-digit OTP and sign them in
 * @access Public
 */
async function verifyOtp(req, res) {
  try {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const otp = String(req.body.otp ?? "").trim();

    if (!email || !otp) {
      return res.status(400).json({
        success: false,
        message: "Email and verification code are required",
      });
    }

    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "Verification code must be a 6-digit number",
      });
    }

    const user = await userModel.findOne({ email });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Account not found",
      });
    }

    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: "Email is already verified. Please log in.",
      });
    }

    if (user.verificationOtpAttempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message:
          "Too many failed attempts. Please request a new verification code.",
      });
    }

    if (
      !user.verificationOtp ||
      !user.verificationOtpExpiresAt ||
      user.verificationOtpExpiresAt < new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Verification code has expired. Please request a new code.",
      });
    }

    if (!isOtpMatch(otp, user.verificationOtp)) {
      user.verificationOtpAttempts += 1;
      await user.save();

      const remaining = Math.max(
        0,
        MAX_OTP_ATTEMPTS - user.verificationOtpAttempts
      );

      return res.status(400).json({
        success: false,
        message:
          remaining > 0
            ? `Invalid verification code. ${remaining} attempt${
                remaining === 1 ? "" : "s"
              } remaining.`
            : "Too many failed attempts. Please request a new verification code.",
      });
    }

    user.isVerified = true;
    user.verificationOtp = null;
    user.verificationOtpExpiresAt = null;
    user.verificationOtpAttempts = 0;
    await user.save();

    const token = issueSession(res, user);

    sendWelcomeEmail({ email: user.email, username: user.username }).catch(
      (err) => console.error("Failed to send welcome email:", err.message)
    );

    return res.status(200).json({
      success: true,
      message: "Email verified successfully",
      user: formatUser(user),
      token,
    });
  } catch (error) {
    console.error("Verify OTP error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

/**
 * @name resendOtp
 * @description Generate and email a fresh 6-digit OTP to an unverified user
 * @access Public
 */
async function resendOtp(req, res) {
  try {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }

    const user = await userModel.findOne({ email });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email address",
      });
    }

    if (user.isVerified) {
      return res.status(400).json({
        success: false,
        message: "This email is already verified. Please log in.",
      });
    }

    const now = Date.now();
    if (user.verificationOtpLastSentAt) {
      const elapsed = now - user.verificationOtpLastSentAt.getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil(
          (OTP_RESEND_COOLDOWN_MS - elapsed) / 1000
        );
        return res.status(429).json({
          success: false,
          retryAfterSeconds,
          message: `Please wait ${retryAfterSeconds}s before requesting a new code.`,
        });
      }
    }

    const previousLastSentAt = user.verificationOtpLastSentAt;
    const otp = generateOtp();
    user.verificationOtp = hashOtp(otp);
    user.verificationOtpExpiresAt = new Date(now + OTP_EXPIRY_MS);
    user.verificationOtpLastSentAt = new Date(now);
    user.verificationOtpAttempts = 0;
    await user.save();

    try {
      await sendVerificationOtpEmail({
        email: user.email,
        username: user.username,
        otp,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
      });
    } catch (emailError) {
      user.verificationOtpLastSentAt = previousLastSentAt || null;
      await user.save().catch(() => {});
      throw emailError;
    }

    return res.status(200).json({
      success: true,
      message: "A new 6-digit verification code has been sent to your email.",
    });
  } catch (error) {
    console.error("Failed to resend verification OTP:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to send verification email. Please try again.",
    });
  }
}

/**
 * @name loginUser
 * @description Login a verified user with email and password
 * @access Public
 */
async function loginUser(req, res) {
  try {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof req.body.password === "string" ? req.body.password : "";

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await userModel.findOne({ email });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid credentials",
      });
    }

    if (!user.isVerified) {
      const now = Date.now();
      const otpExpired =
        !user.verificationOtp ||
        !user.verificationOtpExpiresAt ||
        user.verificationOtpExpiresAt.getTime() < now;
      const cooldownPassed =
        !user.verificationOtpLastSentAt ||
        now - user.verificationOtpLastSentAt.getTime() >= OTP_RESEND_COOLDOWN_MS;

      let sentNewCode = false;

      if (otpExpired && cooldownPassed) {
        const otp = generateOtp();
        user.verificationOtp = hashOtp(otp);
        user.verificationOtpExpiresAt = new Date(now + OTP_EXPIRY_MS);
        user.verificationOtpLastSentAt = new Date(now);
        user.verificationOtpAttempts = 0;
        await user.save();

        try {
          await sendVerificationOtpEmail({
            email: user.email,
            username: user.username,
            otp,
            expiresInMinutes: OTP_EXPIRY_MINUTES,
          });
          sentNewCode = true;
        } catch (emailErr) {
          console.error("Failed to send OTP on login:", emailErr.message);
        }
      }

      return res.status(403).json({
        success: false,
        requiresVerification: true,
        email: user.email,
        message: sentNewCode
          ? "Your email is not verified yet. We sent a fresh verification code to your inbox."
          : "Please verify your email address before logging in.",
      });
    }

    const token = issueSession(res, user);

    return res.status(200).json({
      success: true,
      message: "User logged in successfully",
      user: formatUser(user),
      token,
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

/**
 * @name logOutUser
 * @description Logout a user and blacklist their valid JWT
 * @access Public
 */
async function logOutUser(req, res) {
  try {
    let token = req.cookies.token;

    if (!token && req.headers.authorization) {
      const authHeader = req.headers.authorization;

      if (authHeader.startsWith("Bearer ")) {
        token = authHeader.split(" ")[1];
      }
    }

    if (token) {
      try {
        jwt.verify(token, process.env.JWT_SECRET);
        await tokenBlackListModel.updateOne(
          { token },
          { $setOnInsert: { token } },
          { upsert: true }
        );
      } catch {
        // Ignore expired or invalid tokens so callers cannot spam the blacklist
      }
    }

    res.clearCookie("token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "None" : "Lax",
      path: "/",
    });

    return res.status(200).json({
      success: true,
      message: "User logged out successfully",
    });
  } catch (error) {
    console.error("Logout error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

/**
 * @name getMe
 * @description Get the current logged-in verified user details
 * @access Private
 */
async function getMe(req, res) {
  try {
    const user = await userModel.findById(req.user.id);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized, user not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "User details fetched successfully",
      user: formatUser(user),
    });
  } catch (error) {
    console.error("GetMe error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

/**
 * @name forgotPassword
 * @description Send a 6-digit password reset OTP without revealing account existence
 * @access Public
 */
async function forgotPassword(req, res) {
  try {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }

    const genericResponse = {
      success: true,
      message:
        "If an account exists with this email, a 6-digit password reset code has been sent.",
    };

    const user = await userModel.findOne({ email });

    if (!user) {
      return res.status(200).json(genericResponse);
    }

    const now = Date.now();
    if (user.resetPasswordOtpLastSentAt) {
      const elapsed = now - user.resetPasswordOtpLastSentAt.getTime();
      if (elapsed < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil(
          (OTP_RESEND_COOLDOWN_MS - elapsed) / 1000
        );
        return res.status(429).json({
          success: false,
          retryAfterSeconds,
          message: `Please wait ${retryAfterSeconds}s before requesting another reset code.`,
        });
      }
    }

    const previousLastSentAt = user.resetPasswordOtpLastSentAt;
    const otp = generateOtp();
    user.resetPasswordOtp = hashOtp(otp);
    user.resetPasswordOtpExpiresAt = new Date(now + OTP_EXPIRY_MS);
    user.resetPasswordOtpLastSentAt = new Date(now);
    user.resetPasswordOtpAttempts = 0;
    await user.save();

    try {
      await sendPasswordResetOtpEmail({
        email: user.email,
        username: user.username,
        otp,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
      });
    } catch (emailError) {
      user.resetPasswordOtpLastSentAt = previousLastSentAt || null;
      await user.save().catch(() => {});
      throw emailError;
    }

    return res.status(200).json(genericResponse);
  } catch (error) {
    console.error("Forgot password error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to send password reset code right now. Please try again.",
    });
  }
}

/**
 * @name resetPassword
 * @description Verify the 6-digit reset OTP and update the user's password
 * @access Public
 */
async function resetPassword(req, res) {
  try {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const otp = String(req.body.otp ?? "").trim();
    const newPassword =
      typeof req.body.newPassword === "string" ? req.body.newPassword : "";

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address",
      });
    }

    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "Reset code must be a 6-digit number",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters long",
      });
    }

    const user = await userModel.findOne({ email });

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired reset code",
      });
    }

    if (user.resetPasswordOtpAttempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message:
          "Too many failed attempts. Please request a new password reset code.",
      });
    }

    if (
      !user.resetPasswordOtp ||
      !user.resetPasswordOtpExpiresAt ||
      user.resetPasswordOtpExpiresAt < new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Reset code has expired. Please request a new one.",
      });
    }

    if (!isOtpMatch(otp, user.resetPasswordOtp)) {
      user.resetPasswordOtpAttempts += 1;
      await user.save();

      const remaining = Math.max(
        0,
        MAX_OTP_ATTEMPTS - user.resetPasswordOtpAttempts
      );

      return res.status(400).json({
        success: false,
        message:
          remaining > 0
            ? `Invalid reset code. ${remaining} attempt${
                remaining === 1 ? "" : "s"
              } remaining.`
            : "Too many failed attempts. Please request a new password reset code.",
      });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.resetPasswordOtp = null;
    user.resetPasswordOtpExpiresAt = null;
    user.resetPasswordOtpAttempts = 0;

    // Proving email ownership via reset OTP also verifies pending accounts
    if (!user.isVerified) {
      user.isVerified = true;
      user.verificationOtp = null;
      user.verificationOtpExpiresAt = null;
      user.verificationOtpAttempts = 0;
    }

    await user.save();

    return res.status(200).json({
      success: true,
      message:
        "Password reset successfully! You can now log in with your new password.",
    });
  } catch (error) {
    console.error("Reset password error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

module.exports = {
  registerUser,
  verifyOtp,
  resendOtp,
  loginUser,
  logOutUser,
  getMe,
  forgotPassword,
  resetPassword,
};
