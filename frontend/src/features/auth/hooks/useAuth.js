import { useCallback, useContext } from "react";
import { AuthContext } from "../auth-context";
import {
  login,
  register,
  verifyOtp,
  resendOtp,
  forgotPassword,
  resetPassword,
  logout,
} from "../services/auth.api";

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }

  const { user, setUser, loading, submitting, setSubmitting } = context;

  const handleLogin = useCallback(
    async ({ email, password }) => {
      setSubmitting(true);

      try {
        const data = await login({ email, password });

        if (data.token) {
          localStorage.setItem("token", data.token);
        }

        setUser(data.user ?? null);

        return { ok: true, requiresVerification: false, error: null };
      } catch (error) {
        const errData = error.response?.data;
        const message =
          errData?.message ||
          error.message ||
          "Login failed. Please check your credentials.";

        console.error("Login failed:", errData || error.message);
        setUser(null);

        return {
          ok: false,
          requiresVerification: Boolean(errData?.requiresVerification),
          email: errData?.email || email,
          error: message,
        };
      } finally {
        setSubmitting(false);
      }
    },
    [setSubmitting, setUser]
  );

  const handleRegister = useCallback(
    async ({ username, email, password }) => {
      setSubmitting(true);

      try {
        const data = await register({ username, email, password });

        if (data.requiresVerification) {
          setUser(null);
          return {
            ok: true,
            requiresVerification: true,
            email: data.email || email,
            message: data.message,
            error: null,
          };
        }

        if (data.token) {
          localStorage.setItem("token", data.token);
        }

        setUser(data.user ?? null);

        return {
          ok: true,
          requiresVerification: false,
          email: data.user?.email || email,
          message: data.message,
          error: null,
        };
      } catch (error) {
        const errData = error.response?.data;
        const message =
          errData?.message ||
          error.message ||
          "Registration failed. Please try again.";

        console.error("Registration failed:", errData || error.message);
        setUser(null);

        return {
          ok: false,
          requiresVerification: Boolean(errData?.requiresVerification),
          email: errData?.email || email,
          error: message,
        };
      } finally {
        setSubmitting(false);
      }
    },
    [setSubmitting, setUser]
  );

  const handleVerifyOtp = useCallback(
    async ({ email, otp }) => {
      setSubmitting(true);

      try {
        const data = await verifyOtp({ email, otp });

        if (data.token) {
          localStorage.setItem("token", data.token);
        }

        setUser(data.user ?? null);

        return { ok: true, error: null };
      } catch (error) {
        const errData = error.response?.data;
        const message =
          errData?.message ||
          error.message ||
          "Verification failed. Please check the code and try again.";

        console.error("OTP verification failed:", errData || error.message);

        return { ok: false, error: message };
      } finally {
        setSubmitting(false);
      }
    },
    [setSubmitting, setUser]
  );

  const handleResendOtp = useCallback(async ({ email }) => {
    try {
      const data = await resendOtp({ email });
      return {
        ok: true,
        message: data.message,
        error: null,
        retryAfterSeconds: 60,
      };
    } catch (error) {
      const errData = error.response?.data;
      const message =
        errData?.message ||
        error.message ||
        "Unable to resend verification code.";

      console.error("Resend OTP failed:", errData || error.message);

      return {
        ok: false,
        message: null,
        error: message,
        retryAfterSeconds: errData?.retryAfterSeconds ?? 0,
      };
    }
  }, []);

  const handleForgotPassword = useCallback(async ({ email }) => {
    try {
      const data = await forgotPassword({ email });
      return {
        ok: true,
        message: data.message,
        error: null,
        retryAfterSeconds: 60,
      };
    } catch (error) {
      const errData = error.response?.data;
      const message =
        errData?.message ||
        error.message ||
        "Unable to send password reset code.";

      console.error("Forgot password failed:", errData || error.message);

      return {
        ok: false,
        message: null,
        error: message,
        retryAfterSeconds: errData?.retryAfterSeconds ?? 0,
      };
    }
  }, []);

  const handleResetPassword = useCallback(
    async ({ email, otp, newPassword }) => {
      setSubmitting(true);

      try {
        const data = await resetPassword({ email, otp, newPassword });
        return { ok: true, message: data.message, error: null };
      } catch (error) {
        const errData = error.response?.data;
        const message =
          errData?.message ||
          error.message ||
          "Unable to reset password. Please check the code and try again.";

        console.error("Reset password failed:", errData || error.message);

        return { ok: false, message: null, error: message };
      } finally {
        setSubmitting(false);
      }
    },
    [setSubmitting]
  );

  const handleLogout = useCallback(async () => {
    setSubmitting(true);

    try {
      await logout();
    } catch (error) {
      console.error("Logout error:", error.response?.data || error.message);
    } finally {
      localStorage.removeItem("token");
      setUser(null);
      setSubmitting(false);
    }
  }, [setSubmitting, setUser]);

  return {
    user,
    loading,
    submitting,
    handleLogin,
    handleRegister,
    handleVerifyOtp,
    handleResendOtp,
    handleForgotPassword,
    handleResetPassword,
    handleLogout,
  };
};
