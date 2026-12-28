const jwt = require("jsonwebtoken");
const tokenBlackListModel = require("../models/tokenBlackList.model");

async function requireAdmin(req, res, next) {
  try {
    const configuredAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();

    if (!configuredAdminEmail || !process.env.ADMIN_PASSWORD) {
      return res.status(503).json({
        success: false,
        message: "Admin access is not configured on the server.",
      });
    }

    let token = req.cookies?.admin_token;

    if (!token && req.headers.authorization) {
      const authHeader = req.headers.authorization;
      if (authHeader.startsWith("Bearer ")) {
        token = authHeader.split(" ")[1];
      }
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required",
      });
    }

    const isBlacklisted = await tokenBlackListModel.findOne({ token });
    if (isBlacklisted) {
      return res.status(401).json({
        success: false,
        message: "Admin session is invalid",
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({
        success: false,
        message: "Admin session expired or invalid",
      });
    }

    if (
      decoded.type !== "admin_session" ||
      decoded.role !== "admin" ||
      decoded.email !== configuredAdminEmail
    ) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Admin privileges required",
      });
    }

    req.admin = { email: decoded.email };
    return next();
  } catch (error) {
    console.error("Admin middleware error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

module.exports = { requireAdmin };
