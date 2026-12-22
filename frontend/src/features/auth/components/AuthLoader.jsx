
import React from "react";
import "./auth-loader.scss";

const AuthLoader = () => {
  return (
    <div className="auth-loader-page">
      <div className="auth-loader-content">

        <div className="auth-loader-logo">
          <svg viewBox="0 0 40 40" fill="none">
            <path
              d="M9 3L20 7L31 3L37 9L33 20L37 31L31 37L20 33L9 37L3 31L7 20L3 9Z"
              fill="currentColor"
            />
            <path
              d="M15 15H25V25H15V15Z"
              fill="#080808"
            />
          </svg>
        </div>

        <h2>AI Interview Prep</h2>

        <div className="auth-loader-spinner">
          <span></span>
        </div>

        <h3>Preparing your workspace</h3>

        <p>
          Securely restoring your session.
          <br />
          Just a moment...
        </p>

        <div className="auth-loader-progress">
          <span></span>
        </div>

        <span className="auth-loader-caption">
          AI-POWERED INTERVIEW PREPARATION
        </span>

      </div>
    </div>
  );
};

export default AuthLoader;
