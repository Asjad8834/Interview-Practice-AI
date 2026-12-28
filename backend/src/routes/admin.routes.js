const express = require("express");
const adminRouter = express.Router();

const adminController = require("../controllers/admin.controller");
const { requireAdmin } = require("../middlewares/admin.middleware");
const { authLimiter } = require("../middlewares/rateLimit.middleware");

adminRouter.post("/login", authLimiter, adminController.adminLogin);
adminRouter.post("/logout", adminController.adminLogout);

adminRouter.get("/me", requireAdmin, adminController.getAdminMe);
adminRouter.get("/overview", requireAdmin, adminController.getAdminOverview);

adminRouter.get("/users", requireAdmin, adminController.getAdminUsers);
adminRouter.patch(
  "/users/:userId/verify",
  requireAdmin,
  adminController.verifyUserByAdmin
);
adminRouter.post(
  "/users/:userId/notify",
  requireAdmin,
  adminController.sendUserNotificationByAdmin
);
adminRouter.delete(
  "/users/:userId",
  requireAdmin,
  adminController.deleteUserByAdmin
);

adminRouter.get("/reports", requireAdmin, adminController.getAdminReports);
adminRouter.delete(
  "/reports/:reportId",
  requireAdmin,
  adminController.deleteReportByAdmin
);

adminRouter.get(
  "/notifications",
  requireAdmin,
  adminController.getAdminNotifications
);
adminRouter.delete(
  "/notifications/:notificationId",
  requireAdmin,
  adminController.deleteNotificationByAdmin
);

module.exports = adminRouter;
