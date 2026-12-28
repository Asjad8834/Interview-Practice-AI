import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import "../styles/home.scss";
import { useInterview } from "../hooks/useInterview";
import { useAuth } from "../../auth/hooks/useAuth";
import LoadingScreen from "../../../components/LoadingScreen";
import LogoutIcon from "../../../components/LogoutIcon";
import NotificationBell from "../../../components/NotificationBell";
import UserBadge from "../../../components/UserBadge";

const MAX_RESUME_SIZE_BYTES = 3 * 1024 * 1024;

const formatFileSize = (bytes) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const getScoreClass = (score) => {
  if (score >= 80) return "score--high";
  if (score >= 60) return "score--mid";
  return "score--low";
};

const Home = () => {
  const { generating, generateReport, getReports, reports } = useInterview();
  const { user, submitting: authSubmitting, handleLogout } = useAuth();

  const [jobDescription, setJobDescription] = useState("");
  const [selfDescription, setSelfDescription] = useState("");
  const [resumeFile, setResumeFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [formError, setFormError] = useState("");
  const resumeInputRef = useRef(null);

  const navigate = useNavigate();

  useEffect(() => {
    getReports();
  }, [getReports]);

  const validateAndSelectFile = (file) => {
    if (!file) return;

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      setFormError("Please upload a PDF file (.pdf).");
      return;
    }

    if (file.size > MAX_RESUME_SIZE_BYTES) {
      setFormError("Resume file must be 3MB or smaller.");
      return;
    }

    setFormError("");
    setResumeFile(file);
  };

  const handleFileInputChange = (e) => {
    const file = e.target.files?.[0];
    validateAndSelectFile(file);
  };

  const handleClearFile = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setResumeFile(null);
    if (resumeInputRef.current) {
      resumeInputRef.current.value = "";
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    validateAndSelectFile(file);
  };

  const handleGenerateReport = async () => {
    if (!jobDescription.trim()) {
      setFormError("Please paste the target job description.");
      return;
    }

    if (!resumeFile) {
      setFormError("Please upload your resume in PDF format (max 3MB).");
      return;
    }

    setFormError("");

    const result = await generateReport({
      jobDescription: jobDescription.trim(),
      selfDescription: selfDescription.trim(),
      resumeFile,
    });

    if (result.ok && result.report?._id) {
      navigate(`/interview/${result.report._id}`);
    } else if (result.error) {
      setFormError(result.error);
    }
  };

  const handleLogoutClick = async () => {
    await handleLogout();
    navigate("/login", { replace: true });
  };

  if (generating) {
    return (
      <LoadingScreen
        title="Generating your interview plan"
        subtitle="Analyzing your resume and the job description to craft tailored questions and a preparation roadmap."
        status="BUILDING YOUR INTERVIEW PLAN"
      />
    );
  }

  return (
    <div className="home-page">
      {/* Top Account Bar */}
      <div className="home-topbar">
        <UserBadge user={user} variant="topbar" />

        <NotificationBell align="right" />

        <button
          type="button"
          className="home-logout-btn"
          onClick={handleLogoutClick}
          disabled={authSubmitting}
          aria-label="Logout"
        >
          <LogoutIcon size={16} />
          <span>Logout</span>
        </button>
      </div>

      {/* Page Header */}
      <header className="page-header">
        <div className="page-header__content">
          <h1>
            Create Your Custom{" "}
            <span className="highlight">Interview Plan</span>
          </h1>

          <p>
            Let our AI analyze the job requirements and your unique profile to
            build a winning strategy.
          </p>
        </div>
      </header>

      {/* Main Card */}
      <div className="interview-card">
        <div className="interview-card__body">
          {/* Left Panel - Job Description */}
          <div className="panel panel--left">
            <div className="panel__header">
              <span className="panel__icon" aria-hidden="true">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
                  <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                </svg>
              </span>

              <h2>Target Job Description</h2>

              <span className="badge badge--required">Required</span>
            </div>

            <textarea
              value={jobDescription}
              onChange={(e) => {
                setJobDescription(e.target.value);
                if (formError) setFormError("");
              }}
              className="panel__textarea"
              placeholder={`Paste the full job description here...\ne.g. 'Senior Frontend Engineer at Google requires proficiency in React, TypeScript, and large-scale system design...'`}
              maxLength={5000}
              aria-label="Target Job Description"
            />

            <div className="char-counter">
              {jobDescription.length} / 5000 chars
            </div>
          </div>

          <div className="panel-divider" />

          {/* Right Panel - Profile */}
          <div className="panel panel--right">
            <div className="panel__header">
              <span className="panel__icon" aria-hidden="true">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </span>

              <h2>Your Profile</h2>
            </div>

            {/* Upload Resume */}
            <div className="upload-section">
              <label className="section-label" htmlFor="resume">
                Upload Resume
                <span className="badge badge--required">Required</span>
              </label>

              <label
                className={`dropzone ${isDragging ? "dropzone--active" : ""} ${resumeFile ? "dropzone--has-file" : ""
                  }`}
                htmlFor="resume"
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <span className="dropzone__icon" aria-hidden="true">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="28"
                    height="28"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="16 16 12 12 8 16" />
                    <line x1="12" y1="12" x2="12" y2="21" />
                    <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
                  </svg>
                </span>

                {resumeFile ? (
                  <>
                    <p className="dropzone__title">{resumeFile.name}</p>
                    <p className="dropzone__subtitle">
                      {formatFileSize(resumeFile.size)} &bull; Click or drop to
                      replace
                    </p>
                    <button
                      type="button"
                      className="dropzone__remove"
                      onClick={handleClearFile}
                    >
                      Remove file
                    </button>
                  </>
                ) : (
                  <>
                    <p className="dropzone__title">
                      Click to upload or drag &amp; drop
                    </p>
                    <p className="dropzone__subtitle">PDF only (Max 3MB)</p>
                  </>
                )}

                <input
                  ref={resumeInputRef}
                  hidden
                  type="file"
                  id="resume"
                  name="resume"
                  accept=".pdf,application/pdf"
                  onChange={handleFileInputChange}
                />
              </label>
            </div>

            {/* Optional Self-Description */}
            <div className="self-description">
              <label className="section-label" htmlFor="selfDescription">
                Additional Self-Description
                <span className="badge badge--optional">Quick Self Description</span>
              </label>

              <textarea
                value={selfDescription}
                onChange={(e) => setSelfDescription(e.target.value)}
                id="selfDescription"
                name="selfDescription"
                className="panel__textarea panel__textarea--short"
                placeholder="Highlight specific projects, target seniority, or areas you want to focus on..."
              />
            </div>

            {/* Info Box */}
            <div className="info-box">
              <span className="info-box__icon" aria-hidden="true">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line
                    x1="12"
                    y1="8"
                    x2="12"
                    y2="12"
                    stroke="#1a1f27"
                    strokeWidth="2"
                  />
                  <line
                    x1="12"
                    y1="16"
                    x2="12.01"
                    y2="16"
                    stroke="#1a1f27"
                    strokeWidth="2"
                  />
                </svg>
              </span>

              <p>
                A <strong>Job Description</strong> and a{" "}
                <strong>Resume PDF (max 3MB)</strong> are required to generate
                your personalized interview plan.
              </p>
            </div>
          </div>
        </div>

        {formError && (
          <div className="form-error" role="alert">
            {formError}
          </div>
        )}

        {/* Card Footer */}
        <div className="interview-card__footer">
          <span className="footer-info">
            AI-Powered Strategy Generation &bull; Approx 30s
          </span>

          <button
            type="button"
            onClick={handleGenerateReport}
            className="generate-btn"
            disabled={generating}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" />
            </svg>
            Generate My Interview Strategy
          </button>
        </div>
      </div>

      {/* Recent Reports List */}
      {reports.length > 0 && (
        <section className="recent-reports">
          <h2>My Recent Interview Plans</h2>

          <ul className="reports-list">
            {reports.map((item) => (
              <li key={item._id} className="report-item">
                <button
                  type="button"
                  className="report-item__btn"
                  onClick={() => navigate(`/interview/${item._id}`)}
                >
                  <h3>{item.title || "Untitled Position"}</h3>

                  <p className="report-meta">
                    Generated on{" "}
                    {new Date(item.createdAt).toLocaleDateString()}
                  </p>

                  <p
                    className={`match-score ${getScoreClass(item.matchScore)}`}
                  >
                    Match Score: {item.matchScore}%
                  </p>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Page Footer */}
      <footer className="page-footer">
        <span>AI Interview Prep &bull; Personalized interview strategy</span>
      </footer>
    </div>
  );
};

export default Home;
