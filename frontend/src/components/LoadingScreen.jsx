import "./loading-screen.scss";

const LoadingScreen = ({
  title = "Preparing your interview",
  subtitle = "Analyzing your profile and organizing your personalized interview questions.",
  status = "BUILDING YOUR INTERVIEW PLAN",
}) => {
  return (
    <main className="loading-screen" role="status" aria-live="polite">
      <div className="loading-screen__content">
        <div className="loading-screen__visual" aria-hidden="true">
          <div className="loading-screen__orbit loading-screen__orbit--one" />
          <div className="loading-screen__orbit loading-screen__orbit--two" />
          <div className="loading-screen__logo">AI</div>
        </div>

        <span className="loading-screen__eyebrow">AI INTERVIEW PREP</span>

        <h1>{title}</h1>

        <p>{subtitle}</p>

        <div className="loading-screen__progress" aria-hidden="true">
          <span />
        </div>

        <span className="loading-screen__status">{status}</span>
      </div>
    </main>
  );
};

export default LoadingScreen;
