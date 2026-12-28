import axios from "axios";

const ADMIN_TOKEN_KEY = "adminToken";
const apiOrigin = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

const adminApi = axios.create({
  baseURL: `${apiOrigin}/api/admin`,
  withCredentials: true,
  timeout: 30000,
});

adminApi.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem(ADMIN_TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

adminApi.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || "";

    if ((status === 401 || status === 403) && !url.includes("/login")) {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      window.dispatchEvent(new Event("admin:unauthorized"));
    }

    return Promise.reject(error);
  }
);

export const getStoredAdminToken = () =>
  sessionStorage.getItem(ADMIN_TOKEN_KEY);

export const setStoredAdminToken = (token) => {
  if (token) {
    sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  }
};

export const adminLogin = async ({ email, password }) => {
  const { data } = await adminApi.post("/login", { email, password });
  return data;
};

export const adminLogout = async () => {
  const { data } = await adminApi.post("/logout");
  return data;
};

export const fetchAdminMe = async () => {
  const { data } = await adminApi.get("/me");
  return data;
};

export const fetchAdminOverview = async () => {
  const { data } = await adminApi.get("/overview");
  return data;
};

export const fetchAdminUsers = async ({
  search = "",
  status = "all",
  page = 1,
  limit = 15,
} = {}) => {
  const { data } = await adminApi.get("/users", {
    params: { search, status, page, limit },
  });
  return data;
};

export const verifyAdminUser = async (userId) => {
  const { data } = await adminApi.patch(`/users/${userId}/verify`);
  return data;
};

export const deleteAdminUser = async (userId) => {
  const { data } = await adminApi.delete(`/users/${userId}`);
  return data;
};

export const fetchAdminReports = async ({
  search = "",
  page = 1,
  limit = 12,
} = {}) => {
  const { data } = await adminApi.get("/reports", {
    params: { search, page, limit },
  });
  return data;
};

export const deleteAdminReport = async (reportId) => {
  const { data } = await adminApi.delete(`/reports/${reportId}`);
  return data;
};

export const sendAdminNotification = async (
  userId,
  { title, message, type = "info", sendEmail = false }
) => {
  const { data } = await adminApi.post(`/users/${userId}/notify`, {
    title,
    message,
    type,
    sendEmail,
  });
  return data;
};

export const fetchAdminNotifications = async ({
  search = "",
  page = 1,
  limit = 15,
} = {}) => {
  const { data } = await adminApi.get("/notifications", {
    params: { search, page, limit },
  });
  return data;
};

export const deleteAdminNotification = async (notificationId) => {
  const { data } = await adminApi.delete(`/notifications/${notificationId}`);
  return data;
};
