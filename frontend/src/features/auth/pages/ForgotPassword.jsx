import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, Link } from "react-router";

import { useAuth } from "../hooks/useAuth";
import AuthLayout from "../components/AuthLayout";
import AuthLoader from "../components/AuthLoader";
import "../auth.form.scss";

const OTP_LENGTH = 6;

const ForgotPassword = () => {
  const navigate = useNavigate();
  const {
    user,
    loading,
    submitting,
    handleForgotPassword,
    handleResetPassword,
  } = useAuth();

  const [step, setStep] = useState(1); // 1 = request OTP, 2 = verify OTP + new password
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState(Array(OTP_LENGTH).fill(""));
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [sendingCode, setSendingCode] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const inputRefs = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;

    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [cooldown]);

  if (loading) {
    return <AuthLoader />;
  }

  if (user && user.isVerified !== false) {
    return <Navigate to="/" replace />;
  }

  const otpValue = digits.join("");

  const handleRequestCode = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    setSendingCode(true);
    const result = await handleForgotPassword({ email: trimmedEmail });
    setSendingCode(false);

    if (result.ok) {
      setNotice(result.message);
      setStep(2);
      setDigits(Array(OTP_LENGTH).fill(""));
      setCooldown(result.retryAfterSeconds || 60);
    } else {
      setError(result.error);
      if (result.retryAfterSeconds > 0) {
        setCooldown(result.retryAfterSeconds);
      }
    }
  };

  const handleResendCode = async () => {
    setError("");
    setNotice("");
    setSendingCode(true);

    const result = await handleForgotPassword({ email: email.trim() });
    setSendingCode(false);

    if (result.ok) {
      setNotice("A new 6-digit reset code has been sent to your email.");
      setDigits(Array(OTP_LENGTH).fill(""));
      setCooldown(result.retryAfterSeconds || 60);
      inputRefs.current[0]?.focus();
    } else {
      setError(result.error);
      if (result.retryAfterSeconds > 0) {
        setCooldown(result.retryAfterSeconds);
      }
    }
  };

  const handleDigitChange = (index, rawValue) => {
    const cleaned = rawValue.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }

    const next = [...digits];

    if (cleaned.length > 1) {
      cleaned
        .slice(0, OTP_LENGTH - index)
        .split("")
        .forEach((char, offset) => {
          next[index + offset] = char;
        });
      setDigits(next);
      const focusIdx = Math.min(index + cleaned.length, OTP_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
    } else {
      next[index] = cleaned;
      setDigits(next);
      if (index < OTP_LENGTH - 1) {
        inputRefs.current[index + 1]?.focus();
      }
    }

    if (error) setError("");
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);

    if (!pasted) return;

    const next = Array(OTP_LENGTH).fill("");
    pasted.split("").forEach((char, idx) => {
      next[idx] = char;
    });
    setDigits(next);
    setError("");

    const focusIdx = Math.min(pasted.length, OTP_LENGTH - 1);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (otpValue.length !== OTP_LENGTH) {
      setError("Please enter all 6 digits of your reset code.");
      return;
    }

    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    const result = await handleResetPassword({
      email: email.trim(),
      otp: otpValue,
      newPassword,
    });

    if (result.ok) {
      navigate("/login", {
        replace: true,
        state: {
          notice:
            result.message ||
            "Password reset successfully! Sign in with your new password.",
        },
      });
    } else {
      setError(result.error);
    }
  };

  return (
    <AuthLayout
      title={step === 1 ? "Forgot Password" : "Reset Password"}
      subtitle={
        step === 1
          ? "Enter your email to receive a 6-digit password reset code"
          : "Enter the reset code and choose a new password"
      }
      navLabel="Login"
      navTo="/login"
    >
      <div className="form-container">
        {step === 1 ? (
          <form onSubmit={handleRequestCode}>
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <div className="input-group">
              <label htmlFor="forgot-email">Email</label>

              <input
                type="email"
                id="forgot-email"
                name="email"
                placeholder="Enter your registered email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError("");
                }}
                required
              />
            </div>

            <button
              className="auth-submit"
              type="submit"
              disabled={sendingCode}
            >
              <span className="auth-button-content">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  width="21"
                  height="21"
                  aria-hidden="true"
                >
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                  <polyline points="22,6 12,13 2,6" />
                </svg>
                {sendingCode ? "Sending code..." : "Send Reset Code"}
              </span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetSubmit}>
            {notice && (
              <p className="auth-notice" role="status">
                {notice}
              </p>
            )}

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <div className="otp-email-pill">
              <span>Reset code sent to</span>
              <strong>{email.trim()}</strong>
              <button
                type="button"
                className="otp-change-email"
                onClick={() => {
                  setStep(1);
                  setError("");
                  setNotice("");
                }}
              >
                Use a different email
              </button>
            </div>

            <div className="input-group">
              <label htmlFor="reset-otp-0">6-Digit Reset Code</label>

              <div className="otp-grid" onPaste={handlePaste}>
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      inputRefs.current[index] = el;
                    }}
                    id={`reset-otp-${index}`}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    maxLength={6}
                    className="otp-input"
                    value={digit}
                    onChange={(e) => handleDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    aria-label={`Reset code digit ${index + 1}`}
                  />
                ))}
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="new-password">New Password</label>

              <input
                type="password"
                id="new-password"
                name="newPassword"
                placeholder="At least 6 characters"
                autoComplete="new-password"
                minLength={6}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (error) setError("");
                }}
                required
              />
            </div>

            <div className="input-group">
              <label htmlFor="confirm-password">Confirm New Password</label>

              <input
                type="password"
                id="confirm-password"
                name="confirmPassword"
                placeholder="Re-enter your new password"
                autoComplete="new-password"
                minLength={6}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError("");
                }}
                required
              />
            </div>

            <button
              className="auth-submit"
              type="submit"
              disabled={submitting || otpValue.length !== OTP_LENGTH}
            >
              <span className="auth-button-content">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  width="21"
                  height="21"
                  aria-hidden="true"
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                {submitting ? "Updating password..." : "Reset Password"}
              </span>
            </button>

            <div className="otp-resend">
              <span>Didn&apos;t receive the code?</span>
              <button
                type="button"
                className="otp-resend-btn"
                onClick={handleResendCode}
                disabled={sendingCode || cooldown > 0}
              >
                {sendingCode
                  ? "Sending..."
                  : cooldown > 0
                    ? `Resend code in ${cooldown}s`
                    : "Resend code"}
              </button>
            </div>
          </form>
        )}

        <p className="auth-switch">
          Remembered your password? <Link to="/login">Back to Login</Link>
        </p>
      </div>
    </AuthLayout>
  );
};

export default ForgotPassword;
