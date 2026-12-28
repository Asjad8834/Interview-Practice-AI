const mongoose = require("mongoose");
const notificationModel = require("../models/notification.model");

async function getMyNotifications(req, res) {
  try {
    const [notifications, unreadCount] = await Promise.all([
      notificationModel
        .find({ user: req.user.id })
        .sort({ createdAt: -1 })
        .limit(30)
        .select("title message type isRead readAt createdAt")
        .lean(),
      notificationModel.countDocuments({ user: req.user.id, isRead: false }),
    ]);

    return res.status(200).json({
      success: true,
      notifications,
      unreadCount,
    });
  } catch (error) {
    console.error("Get notifications error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load notifications",
    });
  }
}

async function markNotificationAsRead(req, res) {
  try {
    const { notificationId } = req.params;

    if (!mongoose.isValidObjectId(notificationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID",
      });
    }

    const updated = await notificationModel.findOneAndUpdate(
      { _id: notificationId, user: req.user.id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true, projection: "title message type isRead readAt createdAt" }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    return res.status(200).json({
      success: true,
      notification: updated,
    });
  } catch (error) {
    console.error("Mark notification read error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update notification",
    });
  }
}

async function markAllNotificationsAsRead(req, res) {
  try {
    await notificationModel.updateMany(
      { user: req.user.id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );

    return res.status(200).json({
      success: true,
      message: "All notifications marked as read",
    });
  } catch (error) {
    console.error("Mark all notifications read error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update notifications",
    });
  }
}

async function deleteMyNotification(req, res) {
  try {
    const { notificationId } = req.params;

    if (!mongoose.isValidObjectId(notificationId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID",
      });
    }

    const deleted = await notificationModel.findOneAndDelete({
      _id: notificationId,
      user: req.user.id,
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Notification dismissed",
    });
  } catch (error) {
    console.error("Delete notification error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to dismiss notification",
    });
  }
}

module.exports = {
  getMyNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteMyNotification,
};
