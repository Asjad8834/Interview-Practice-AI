import api from "../../../services/api";

export async function register({ username, email, password }) {
  const { data } = await api.post("/auth/register", {
    username,
    email,
    password,
  });

  return data;
}

export async function verifyOtp({ email, otp }) {
  const { data } = await api.post("/auth/verify-otp", {
    email,
    otp,
  });

  return data;
}

export async function resendOtp({ email }) {
  const { data } = await api.post("/auth/resend-otp", {
    email,
  });

  return data;
}

export async function login({ email, password }) {
  const { data } = await api.post("/auth/login", {
    email,
    password,
  });

  return data;
}

export async function forgotPassword({ email }) {
  const { data } = await api.post("/auth/forgot-password", {
    email,
  });

  return data;
}

export async function resetPassword({ email, otp, newPassword }) {
  const { data } = await api.post("/auth/reset-password", {
    email,
    otp,
    newPassword,
  });

  return data;
}

export async function logout() {
  const { data } = await api.post("/auth/logout");

  return data;
}

export async function getMe() {
  const { data } = await api.get("/auth/get-me");

  return data;
}
