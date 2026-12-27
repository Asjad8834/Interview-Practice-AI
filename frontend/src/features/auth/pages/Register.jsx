import { useState } from "react";
import { Navigate, useNavigate, Link } from "react-router";

import { useAuth } from "../hooks/useAuth";
import AuthLayout from "../components/AuthLayout";
import AuthLoader from "../components/AuthLoader";
import "../auth.form.scss";

const Register = () => {
  const navigate = useNavigate();
  const { user, loading, submitting, handleRegister } = useAuth();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  if (loading) {
    return <AuthLoader />;
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const result = await handleRegister({
      username: username.trim(),
      email: email.trim(),
      password,
    });

    if (result.requiresVerification) {
      const targetEmail = result.email || email.trim();
      sessionStorage.setItem("pendingVerificationEmail", targetEmail);
      navigate("/verify-email", {
        state: {
          email: targetEmail,
          notice: result.message || result.error,
          codeJustSent: result.ok,
        },
      });
      return;
    }

    if (result.ok) {
      navigate("/", { replace: true });
    } else {
      setError(result.error);
    }
  };

  return (
    <AuthLayout
      title="Register"
      subtitle="Create your free AI Interview Prep account"
      navLabel="Login"
      navTo="/login"
    >
      <div className="form-container">
        <form onSubmit={handleSubmit}>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <div className="input-group">
            <label htmlFor="username">Username</label>

            <input
              type="text"
              id="username"
              name="username"
              placeholder="Enter username (3–30 chars)"
              autoComplete="username"
              minLength={3}
              maxLength={30}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (error) setError("");
              }}
              required
            />
          </div>

          <div className="input-group">
            <label htmlFor="email">Email</label>

            <input
              type="email"
              id="email"
              name="email"
              placeholder="Enter email address"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              required
            />
          </div>

          <div className="input-group">
            <label htmlFor="password">Password</label>

            <input
              type="password"
              id="password"
              name="password"
              placeholder="At least 6 characters"
              autoComplete="new-password"
              minLength={6}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError("");
              }}
              required
            />
          </div>

          <button
            className="auth-submit"
            type="submit"
            disabled={submitting}
          >
            <span className="auth-button-content">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                width="23"
                height="23"
                aria-hidden="true"
              >
                <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="10" cy="7" r="4" />
                <path d="M20 8v6M17 11h6" />
              </svg>

              {submitting ? "Creating account..." : "Register"}
            </span>
          </button>
        </form>

        <p className="auth-switch">
          Already have an account?{" "}
          <Link to="/login">Login</Link>
        </p>
      </div>
    </AuthLayout>
  );
};

export default Register;
