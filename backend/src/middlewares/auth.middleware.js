const jwt = require("jsonwebtoken");
const tokenBlackListModel = require("../models/tokenBlackList.model");
const userModel = require("../models/user.model");

async function authUser(req, res, next) {
  try {
    let token = req.cookies.token;

    if (!token && req.headers.authorization) {
      const authHeader = req.headers.authorization;

      if (authHeader.startsWith("Bearer ")) {
        token = authHeader.split(" ")[1];
      }
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized, token missing",
      });
    }

    const isTokenBlackListed = await tokenBlackListModel.findOne({ token });

    if (isTokenBlackListed) {
      return res.status(401).json({
        success: false,
        message: "Token is invalid",
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({
        success: false,
        message: "Unauthorized, invalid or expired token",
      });
    }

    const user = await userModel
      .findById(decoded.id)
      .select("_id username email isVerified");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized, user not found",
      });
    }

    if (!user.isVerified) {
      return res.status(403).json({
        success: false,
        requiresVerification: true,
        email: user.email,
        message: "Please verify your email address to access this application",
      });
    }

    req.user = {
      id: user._id.toString(),
      username: user.username,
      email: user.email,
      isVerified: user.isVerified,
    };

    next();
  } catch (error) {
    console.error("Auth middleware error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

module.exports = { authUser };
