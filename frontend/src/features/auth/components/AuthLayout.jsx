
import React from "react";
import { Link } from "react-router";
import "./auth.layout.scss";

const AuthLayout = ({ title, subtitle, navLabel, navTo, children }) => {
  return (
    <div className="auth-page">

      <header className="auth-header">

        <nav className="auth-navbar">

          <Link to="/" className="auth-brand">
            <svg
              viewBox="0 0 40 40"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M9 3L20 7L31 3L37 9L33 20L37 31L31 37L20 33L9 37L3 31L7 20L3 9Z"
                fill="currentColor"
              />
              <path
                d="M15 15H25V25H15V15Z"
                fill="white"
              />
            </svg>

            <span>AI Interview Prep</span>
          </Link>

          <Link to={navTo} className="auth-nav-link">
            {navLabel}
          </Link>

        </nav>

        <div className="auth-heading">
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>

        <svg
          className="auth-wave"
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 0H1440V0C1360 55 1305 45 1245 91C1160 157 1060 142 940 145C800 147 750 153 660 157C520 164 440 140 340 104C240 67 165 86 85 55C42 39 15 18 0 10V0Z"
            fill="white"
          />
        </svg>

      </header>

      <main className="auth-main">

        {children}

        <div className="auth-decoration" aria-hidden="true">
          ✦
        </div>

      </main>

    </div>
  );
};

export default AuthLayout;
