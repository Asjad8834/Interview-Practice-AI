import BrandLogo from "../../../components/BrandLogo";
import "./auth-loader.scss";

const AuthLoader = () => {
  return (
    <div className="auth-loader-page">
      <div className="auth-loader-content">
        <div className="auth-loader-logo">
          <BrandLogo innerFill="#080808" />
        </div>

        <h2>AI Interview Prep</h2>

        <div className="auth-loader-spinner" aria-hidden="true" />

        <h3>Preparing your workspace</h3>

        <p>
          Securely restoring your session.
          <br />
          Just a moment...
        </p>

        <div className="auth-loader-progress" aria-hidden="true">
          <span />
        </div>

        <span className="auth-loader-caption">
          AI-POWERED INTERVIEW PREPARATION
        </span>
      </div>
    </div>
  );
};

export default AuthLoader;
