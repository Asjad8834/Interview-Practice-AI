import { useState } from "react";
import { Navigate, useNavigate, Link } from "react-router";

import { useAuth } from "../hooks/useAuth";
import AuthLayout from "../components/AuthLayout";
import AuthLoader from "../components/AuthLoader";
import "../auth.form.scss";

const Login = () => {
  const navigate = useNavigate();
  const { user, loading, submitting, handleLogin } = useAuth();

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

    const result = await handleLogin({
      email: email.trim(),
      password,
    });

    if (result.requiresVerification) {
      const targetEmail = result.email || email.trim();
      sessionStorage.setItem("pendingVerificationEmail", targetEmail);
      navigate("/verify-email", {
        state: {
          email: targetEmail,
          notice: result.error,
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
      title="Login"
      subtitle="Sign in to continue your interview prep"
      navLabel="Register"
      navTo="/register"
    >
      <div className="form-container">
        <form onSubmit={handleSubmit}>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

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
              placeholder="Enter your password"
              autoComplete="current-password"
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
                <path d="M10 17l5-5-5-5" />
                <path d="M15 12H3" />
                <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />
              </svg>

              {submitting ? "Logging in..." : "Login"}
            </span>
          </button>
        </form>

        <p className="auth-switch">
          Don&apos;t have an account?{" "}
          <Link to="/register">Register</Link>
        </p>
      </div>
    </AuthLayout>
  );
};

export default Login;
