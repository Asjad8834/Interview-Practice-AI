const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const userModel = require("../models/user.model");
const interviewReportModel = require("../models/interviewReport.model");
const notificationModel = require("../models/notification.model");
const tokenBlackListModel = require("../models/tokenBlackList.model");
const { sendAdminNotificationEmail } = require("../services/email.service");

const ALLOWED_NOTIFICATION_TYPES = new Set([
  "info",
  "success",
  "warning",
  "announcement",
]);

const safeCompare = (a = "", b = "") => {
  const hashA = crypto.createHash("sha256").update(String(a)).digest();
  const hashB = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
};

const escapeRegex = (str = "") =>
  String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const formatDateKey = (date) => date.toISOString().slice(0, 10);

async function adminLogin(req, res) {
  try {
    const configuredEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const configuredPassword = process.env.ADMIN_PASSWORD;

    if (!configuredEmail || !configuredPassword) {
      return res.status(503).json({
        success: false,
        message:
          "Admin credentials are not configured on the server (set ADMIN_EMAIL and ADMIN_PASSWORD).",
      });
    }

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

    const emailMatches = safeCompare(email, configuredEmail);
    const passwordMatches = safeCompare(password, configuredPassword);

    if (!emailMatches || !passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid admin credentials",
      });
    }

    const token = jwt.sign(
      { role: "admin", type: "admin_session", email: configuredEmail },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );

    res.cookie("admin_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "None" : "Lax",
      path: "/",
      maxAge: 8 * 60 * 60 * 1000,
    });

    return res.status(200).json({
      success: true,
      message: "Admin login successful",
      admin: { email: configuredEmail },
      token,
    });
  } catch (error) {
    console.error("Admin login error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

async function adminLogout(req, res) {
  try {
    let token = req.cookies?.admin_token;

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
        // Ignore expired or malformed tokens
      }
    }

    res.clearCookie("admin_token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "None" : "Lax",
      path: "/",
    });

    return res.status(200).json({
      success: true,
      message: "Admin logged out successfully",
    });
  } catch (error) {
    console.error("Admin logout error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
}

async function getAdminMe(req, res) {
  return res.status(200).json({
    success: true,
    admin: { email: req.admin.email },
  });
}

async function getAdminOverview(req, res) {
  try {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const trendStart = new Date(now);
    trendStart.setUTCHours(0, 0, 0, 0);
    trendStart.setUTCDate(trendStart.getUTCDate() - 13);

    const [
      totalUsers,
      verifiedUsers,
      newUsers7d,
      newUsers30d,
      totalReports,
      reports7d,
      scoreStats,
      dailySignupsAgg,
      dailyReportsAgg,
      topRolesAgg,
      topSkillGapsAgg,
    ] = await Promise.all([
      userModel.countDocuments(),
      userModel.countDocuments({ isVerified: true }),
      userModel.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      userModel.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
      interviewReportModel.countDocuments(),
      interviewReportModel.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      interviewReportModel.aggregate([
        {
          $group: {
            _id: null,
            avgScore: { $avg: "$matchScore" },
            high: {
              $sum: { $cond: [{ $gte: ["$matchScore", 80] }, 1, 0] },
            },
            mid: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $gte: ["$matchScore", 60] },
                      { $lt: ["$matchScore", 80] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            low: {
              $sum: { $cond: [{ $lt: ["$matchScore", 60] }, 1, 0] },
            },
          },
        },
      ]),
      userModel.aggregate([
        { $match: { createdAt: { $gte: trendStart } } },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m-%d", date: "$createdAt" },
            },
            count: { $sum: 1 },
          },
        },
      ]),
      interviewReportModel.aggregate([
        { $match: { createdAt: { $gte: trendStart } } },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m-%d", date: "$createdAt" },
            },
            count: { $sum: 1 },
          },
        },
      ]),
      interviewReportModel.aggregate([
        { $match: { title: { $exists: true, $ne: "" } } },
        {
          $group: {
            _id: "$title",
            count: { $sum: 1 },
            avgScore: { $avg: "$matchScore" },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      interviewReportModel.aggregate([
        { $unwind: "$skillGaps" },
        {
          $group: {
            _id: "$skillGaps.skill",
            count: { $sum: 1 },
            highSeverity: {
              $sum: {
                $cond: [{ $eq: ["$skillGaps.severity", "high"] }, 1, 0],
              },
            },
          },
        },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
    ]);

    const unverifiedUsers = Math.max(0, totalUsers - verifiedUsers);
    const verificationRate =
      totalUsers > 0 ? Math.round((verifiedUsers / totalUsers) * 100) : 0;

    const scoreSummary = scoreStats[0] || {
      avgScore: 0,
      high: 0,
      mid: 0,
      low: 0,
    };

    const signupsByDate = new Map(dailySignupsAgg.map((d) => [d._id, d.count]));
    const reportsByDate = new Map(dailyReportsAgg.map((d) => [d._id, d.count]));

    const dailyTrend = [];
    for (let i = 0; i < 14; i++) {
      const day = new Date(trendStart);
      day.setUTCDate(trendStart.getUTCDate() + i);
      const key = formatDateKey(day);
      dailyTrend.push({
        date: key,
        label: day.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        }),
        signups: signupsByDate.get(key) || 0,
        reports: reportsByDate.get(key) || 0,
      });
    }

    const mem = process.memoryUsage();
    const systemHealth = {
      mongoConnected: mongoose.connection.readyState === 1,
      emailConfigured: Boolean(
        process.env.RESEND_API_KEY ||
          (process.env.GOOGLE_USER &&
            process.env.GOOGLE_CLIENT_ID &&
            process.env.GOOGLE_CLIENT_SECRET &&
            process.env.GOOGLE_REFRESH_TOKEN)
      ),
      aiConfigured: Boolean(process.env.GOOGLE_GENAI_API_KEY),
      uptimeSeconds: Math.floor(process.uptime()),
      memoryMb: {
        rss: Math.round(mem.rss / (1024 * 1024)),
        heapUsed: Math.round(mem.heapUsed / (1024 * 1024)),
      },
      nodeVersion: process.version,
    };

    return res.status(200).json({
      success: true,
      kpis: {
        totalUsers,
        verifiedUsers,
        unverifiedUsers,
        verificationRate,
        newUsers7d,
        newUsers30d,
        totalReports,
        reports7d,
        avgMatchScore: Math.round(scoreSummary.avgScore || 0),
        scoreDistribution: {
          high: scoreSummary.high || 0,
          mid: scoreSummary.mid || 0,
          low: scoreSummary.low || 0,
        },
      },
      dailyTrend,
      topRoles: topRolesAgg.map((r) => ({
        title: r._id,
        count: r.count,
        avgScore: Math.round(r.avgScore || 0),
      })),
      topSkillGaps: topSkillGapsAgg.map((g) => ({
        skill: g._id,
        count: g.count,
        highSeverity: g.highSeverity,
      })),
      systemHealth,
    });
  } catch (error) {
    console.error("Admin overview error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load admin overview",
    });
  }
}

async function getAdminUsers(req, res) {
  try {
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    const status =
      typeof req.query.status === "string" ? req.query.status : "all";
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const match = {};

    if (status === "verified") {
      match.isVerified = true;
    } else if (status === "unverified") {
      match.isVerified = { $ne: true };
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      match.$or = [{ username: regex }, { email: regex }];
    }

    const reportCollection = interviewReportModel.collection.name;

    const [total, users] = await Promise.all([
      userModel.countDocuments(match),
      userModel.aggregate([
        { $match: match },
        { $sort: { createdAt: -1, _id: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: reportCollection,
            localField: "_id",
            foreignField: "user",
            as: "userReports",
            pipeline: [{ $project: { _id: 1 } }],
          },
        },
        {
          $project: {
            username: 1,
            email: 1,
            isVerified: { $ifNull: ["$isVerified", false] },
            createdAt: 1,
            reportCount: { $size: "$userReports" },
          },
        },
      ]),
    ]);

    return res.status(200).json({
      success: true,
      users,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Admin users list error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load users",
    });
  }
}

async function verifyUserByAdmin(req, res) {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    const user = await userModel.findByIdAndUpdate(
      userId,
      {
        $set: {
          isVerified: true,
          verificationOtp: null,
          verificationOtpExpiresAt: null,
          verificationOtpAttempts: 0,
        },
      },
      { new: true, projection: "username email isVerified createdAt" }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: `${user.username} is now verified`,
      user,
    });
  } catch (error) {
    console.error("Admin verify user error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to verify user",
    });
  }
}

async function deleteUserByAdmin(req, res) {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    const deletedUser = await userModel.findByIdAndDelete(userId);

    if (!deletedUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const [deletedReports] = await Promise.all([
      interviewReportModel.deleteMany({ user: deletedUser._id }),
      notificationModel.deleteMany({ user: deletedUser._id }),
    ]);

    return res.status(200).json({
      success: true,
      message: `Deleted ${deletedUser.username} and ${deletedReports.deletedCount} interview plan(s)`,
    });
  } catch (error) {
    console.error("Admin delete user error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete user",
    });
  }
}

async function getAdminReports(req, res) {
  try {
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 15));
    const skip = (page - 1) * limit;

    const match = {};
    if (search) {
      match.title = new RegExp(escapeRegex(search), "i");
    }

    const [total, rawReports] = await Promise.all([
      interviewReportModel.countDocuments(match),
      interviewReportModel
        .find(match)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select(
          "title matchScore createdAt user skillGaps technicalQuestions behavioralQuestions"
        )
        .populate("user", "username email")
        .lean(),
    ]);

    const reports = rawReports.map((r) => ({
      _id: r._id,
      title: r.title || "Untitled Position",
      matchScore: r.matchScore ?? 0,
      createdAt: r.createdAt,
      user: r.user
        ? { username: r.user.username, email: r.user.email }
        : { username: "Deleted User", email: "" },
      skillGapsCount: r.skillGaps?.length || 0,
      questionsCount:
        (r.technicalQuestions?.length || 0) +
        (r.behavioralQuestions?.length || 0),
    }));

    return res.status(200).json({
      success: true,
      reports,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Admin reports list error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load interview reports",
    });
  }
}

async function deleteReportByAdmin(req, res) {
  try {
    const { reportId } = req.params;

    if (!mongoose.isValidObjectId(reportId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid report ID",
      });
    }

    const deleted = await interviewReportModel.findByIdAndDelete(reportId);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Interview report not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Interview report deleted",
    });
  } catch (error) {
    console.error("Admin delete report error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete interview report",
    });
  }
}

async function sendUserNotificationByAdmin(req, res) {
  try {
    const { userId } = req.params;

    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    const title =
      typeof req.body.title === "string" ? req.body.title.trim() : "";
    const message =
      typeof req.body.message === "string" ? req.body.message.trim() : "";
    const rawType =
      typeof req.body.type === "string" ? req.body.type.trim().toLowerCase() : "info";
    const type = ALLOWED_NOTIFICATION_TYPES.has(rawType) ? rawType : "info";
    const sendEmailCopy = Boolean(req.body.sendEmail);

    if (!title || !message) {
      return res.status(400).json({
        success: false,
        message: "Title and message are required",
      });
    }

    if (title.length > 120) {
      return res.status(400).json({
        success: false,
        message: "Title must be 120 characters or fewer",
      });
    }

    if (message.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Message must be 1000 characters or fewer",
      });
    }

    const targetUser = await userModel
      .findById(userId)
      .select("_id username email");

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    let emailed = false;
    let emailError = null;

    if (sendEmailCopy) {
      try {
        await sendAdminNotificationEmail({
          email: targetUser.email,
          username: targetUser.username,
          title,
          message,
          type,
        });
        emailed = true;
      } catch (err) {
        emailError = err.message;
        console.error(
          `Admin notification email failed for ${targetUser.email}:`,
          err.message
        );
      }
    }

    const notification = await notificationModel.create({
      user: targetUser._id,
      title,
      message,
      type,
      emailed,
      sentBy: req.admin.email,
    });

    const responseMessage = sendEmailCopy
      ? emailed
        ? `Notification sent in-app and via email to ${targetUser.username}`
        : `In-app notification sent to ${targetUser.username}, but email delivery failed`
      : `Notification sent to ${targetUser.username}`;

    return res.status(201).json({
      success: true,
      message: responseMessage,
      emailDelivered: emailed,
      emailError,
      notification,
    });
  } catch (error) {
    console.error("Admin send notification error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to send notification",
    });
  }
}

async function getAdminNotifications(req, res) {
  try {
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 15));
    const skip = (page - 1) * limit;

    const match = {};
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      match.$or = [{ title: regex }, { message: regex }];
    }

    const [total, rawNotifications] = await Promise.all([
      notificationModel.countDocuments(match),
      notificationModel
        .find(match)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("user", "username email")
        .lean(),
    ]);

    const notifications = rawNotifications.map((n) => ({
      _id: n._id,
      title: n.title,
      message: n.message,
      type: n.type,
      isRead: Boolean(n.isRead),
      readAt: n.readAt,
      emailed: Boolean(n.emailed),
      createdAt: n.createdAt,
      user: n.user
        ? { username: n.user.username, email: n.user.email }
        : { username: "Deleted User", email: "" },
    }));

    return res.status(200).json({
      success: true,
      notifications,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error("Admin notifications list error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load notifications",
    });
  }
}

async function deleteNotificationByAdmin(req, res) {
  try {
    const { notificationId } = req.params;

    if (!mongoose.isValidObjectId(notificationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID",
      });
    }

    const deleted = await notificationModel.findByIdAndDelete(notificationId);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification deleted",
    });
  } catch (error) {
    console.error("Admin delete notification error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete notification",
    });
  }
}

module.exports = {
  adminLogin,
  adminLogout,
  getAdminMe,
  getAdminOverview,
  getAdminUsers,
  verifyUserByAdmin,
  deleteUserByAdmin,
  getAdminReports,
  deleteReportByAdmin,
  sendUserNotificationByAdmin,
  getAdminNotifications,
  deleteNotificationByAdmin,
};
