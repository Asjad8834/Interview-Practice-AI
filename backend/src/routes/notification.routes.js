const express = require("express");
const notificationRouter = express.Router();

const authMiddleware = require("../middlewares/auth.middleware");
const notificationController = require("../controllers/notification.controller");

notificationRouter.get(
  "/",
  authMiddleware.authUser,
  notificationController.getMyNotifications
);

notificationRouter.patch(
  "/read-all",
  authMiddleware.authUser,
  notificationController.markAllNotificationsAsRead
);

notificationRouter.patch(
  "/:notificationId/read",
  authMiddleware.authUser,
  notificationController.markNotificationAsRead
);

notificationRouter.delete(
  "/:notificationId",
  authMiddleware.authUser,
  notificationController.deleteMyNotification
);

module.exports = notificationRouter;
