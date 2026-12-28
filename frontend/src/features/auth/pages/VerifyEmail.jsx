import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate, Link } from "react-router";

import { useAuth } from "../hooks/useAuth";
import AuthLayout from "../components/AuthLayout";
import AuthLoader from "../components/AuthLoader";
import "../auth.form.scss";

const OTP_LENGTH = 6;
const PENDING_EMAIL_KEY = "pendingVerificationEmail";

const VerifyEmail = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading, submitting, handleVerifyOtp, handleResendOtp } =
    useAuth();

  const initialEmail =
    location.state?.email || sessionStorage.getItem(PENDING_EMAIL_KEY) || "";
  const initialNotice = location.state?.notice || "";
  const codeJustSent = Boolean(location.state?.codeJustSent);

  const [email, setEmail] = useState(initialEmail);
  const [digits, setDigits] = useState(Array(OTP_LENGTH).fill(""));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(initialNotice);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(codeJustSent ? 60 : 0);

  const inputRefs = useRef([]);

  useEffect(() => {
    if (email) {
      sessionStorage.setItem(PENDING_EMAIL_KEY, email);
    }
  }, [email]);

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter the email address you registered with.");
      return;
    }

    if (otpValue.length !== OTP_LENGTH) {
      setError("Please enter all 6 digits of your verification code.");
      return;
    }

    const result = await handleVerifyOtp({
      email: trimmedEmail,
      otp: otpValue,
    });

    if (result.ok) {
      sessionStorage.removeItem(PENDING_EMAIL_KEY);
      navigate("/", { replace: true });
    } else {
      setError(result.error);
    }
  };

  const handleResend = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address first.");
      return;
    }

    setResending(true);
    setError("");
    setNotice("");

    const result = await handleResendOtp({ email: trimmedEmail });

    setResending(false);

    if (result.ok) {
      setNotice(result.message);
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

  return (
    <AuthLayout
      title="Verify Email"
      subtitle="Enter the 6-digit code sent to your email address"
      navLabel="Login"
      navTo="/login"
    >
      <div className="form-container">
        <form onSubmit={handleSubmit}>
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

          {initialEmail ? (
            <div className="otp-email-pill">
              <span>Verification code sent to</span>
              <strong>{email}</strong>
              <span className="otp-spam-hint">
                Check your spam or junk folder if you don&apos;t see it shortly.
              </span>
            </div>
          ) : (
            <div className="input-group">
              <label htmlFor="verify-email">Email</label>
              <input
                type="email"
                id="verify-email"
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
          )}

          <div className="input-group">
            <label htmlFor="otp-0">6-Digit Verification Code</label>

            <div className="otp-grid" onPaste={handlePaste}>
              {digits.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    inputRefs.current[index] = el;
                  }}
                  id={`otp-${index}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete={index === 0 ? "one-time-code" : "off"}
                  maxLength={6}
                  className="otp-input"
                  value={digit}
                  onChange={(e) => handleDigitChange(index, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(index, e)}
                  aria-label={`Verification digit ${index + 1}`}
                />
              ))}
            </div>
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
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>

              {submitting ? "Verifying..." : "Verify & Continue"}
            </span>
          </button>
        </form>

        <div className="otp-resend">
          <span>Didn&apos;t receive the code?</span>
          <button
            type="button"
            className="otp-resend-btn"
            onClick={handleResend}
            disabled={resending || cooldown > 0}
          >
            {resending
              ? "Sending..."
              : cooldown > 0
                ? `Resend code in ${cooldown}s`
                : "Resend code"}
          </button>
        </div>

        <p className="auth-switch">
          Wrong email? <Link to="/register">Register again</Link>
        </p>
      </div>
    </AuthLayout>
  );
};

export default VerifyEmail;
