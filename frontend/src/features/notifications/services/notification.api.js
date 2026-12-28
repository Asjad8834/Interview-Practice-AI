import api from "../../../services/api";

export const getMyNotifications = async () => {
  const { data } = await api.get("/notifications");
  return data;
};

export const markNotificationRead = async (notificationId) => {
  const { data } = await api.patch(`/notifications/${notificationId}/read`);
  return data;
};

export const markAllNotificationsRead = async () => {
  const { data } = await api.patch("/notifications/read-all");
  return data;
};

export const dismissNotification = async (notificationId) => {
  const { data } = await api.delete(`/notifications/${notificationId}`);
  return data;
};
