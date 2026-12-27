import { useCallback, useContext } from "react";
import { InterviewContext } from "../interview-context";
import {
  getAllInterviewReports,
  generateInterviewReport,
  getInterviewReportById,
  generateResumePdf,
} from "../services/interview.api";

const renderPdfTabMessage = (targetWindow, { title, heading, body, showSpinner }) => {
  const doc = targetWindow.document;
  doc.title = title;

  const style = doc.createElement("style");
  style.textContent = `
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0d1117;
      color: #e6edf3;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 24px;
      box-sizing: border-box;
    }
    .box { text-align: center; max-width: 420px; }
    .spinner {
      width: 40px;
      height: 40px;
      margin: 0 auto 20px;
      border: 4px solid #2a3348;
      border-top-color: #ff2d78;
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    h2 { margin: 0 0 10px; font-size: 1.25rem; }
    p { margin: 0; color: #7d8590; line-height: 1.6; }
  `;

  doc.head.replaceChildren(style);

  const box = doc.createElement("div");
  box.className = "box";

  if (showSpinner) {
    const spinner = doc.createElement("div");
    spinner.className = "spinner";
    box.appendChild(spinner);
  }

  const h2 = doc.createElement("h2");
  h2.textContent = heading;
  box.appendChild(h2);

  const p = doc.createElement("p");
  p.textContent = body;
  box.appendChild(p);

  doc.body.replaceChildren(box);
};

export const useInterview = () => {
  const context = useContext(InterviewContext);

  if (!context) {
    throw new Error("useInterview must be used within an InterviewProvider");
  }

  const {
    loading,
    setLoading,
    generating,
    setGenerating,
    downloadingPdf,
    setDownloadingPdf,
    report,
    setReport,
    reports,
    setReports,
    error,
    setError,
  } = context;

  const generateReport = useCallback(
    async ({ jobDescription, selfDescription, resumeFile }) => {
      setGenerating(true);
      setError(null);

      try {
        const response = await generateInterviewReport({
          jobDescription,
          selfDescription,
          resumeFile,
        });

        const created = response?.interviewReport ?? null;
        setReport(created);

        if (created) {
          setReports((prev) => [
            created,
            ...prev.filter((item) => item._id !== created._id),
          ]);
        }

        return { ok: Boolean(created), report: created, error: null };
      } catch (err) {
        const message =
          err.response?.data?.message ||
          err.message ||
          "Failed to generate interview plan. Please try again.";

        console.error("Error generating interview report:", err);
        setError(message);

        return { ok: false, report: null, error: message };
      } finally {
        setGenerating(false);
      }
    },
    [setGenerating, setError, setReport, setReports]
  );

  const getReportById = useCallback(
    async (interviewId) => {
      setLoading(true);
      setError(null);
      setReport(null);

      try {
        const response = await getInterviewReportById(interviewId);
        const fetched = response?.interviewReport ?? null;
        setReport(fetched);

        return { ok: Boolean(fetched), report: fetched, error: null };
      } catch (err) {
        const message =
          err.response?.data?.message ||
          err.message ||
          "Unable to load this interview report.";

        console.error("Error fetching interview report:", err);
        setReport(null);
        setError(message);

        return { ok: false, report: null, error: message };
      } finally {
        setLoading(false);
      }
    },
    [setLoading, setError, setReport]
  );

  const getReports = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await getAllInterviewReports();
      const list = response?.interviewReports ?? [];
      setReports(list);

      return { ok: true, reports: list, error: null };
    } catch (err) {
      const message =
        err.response?.data?.message ||
        err.message ||
        "Unable to load your recent interview plans.";

      console.error("Error fetching interview reports:", err);
      setError(message);

      return { ok: false, reports: [], error: message };
    } finally {
      setLoading(false);
    }
  }, [setLoading, setError, setReports]);

  const getResumePdf = useCallback(
    async (interviewReportId) => {
      setDownloadingPdf(true);

      const pdfWindow = window.open("", "_blank");

      try {
        if (!pdfWindow) {
          return {
            ok: false,
            error: "Popup was blocked. Please allow popups for this site.",
          };
        }

        renderPdfTabMessage(pdfWindow, {
          title: "Generating Resume...",
          heading: "Generating your resume...",
          body: "Please wait while your personalized resume is created.",
          showSpinner: true,
        });

        const pdfData = await generateResumePdf({ interviewReportId });
        const blob = new Blob([pdfData], { type: "application/pdf" });
        const url = window.URL.createObjectURL(blob);

        if (!pdfWindow.closed) {
          pdfWindow.location.href = url;
        }

        setTimeout(() => {
          window.URL.revokeObjectURL(url);
        }, 60000);

        return { ok: true, error: null };
      } catch (err) {
        const message =
          err.response?.data?.message ||
          err.message ||
          "Unable to generate resume PDF. Please try again.";

        console.error("Error generating resume PDF:", err);

        if (pdfWindow && !pdfWindow.closed) {
          renderPdfTabMessage(pdfWindow, {
            title: "Unable to generate resume",
            heading: "Unable to generate resume",
            body: message,
            showSpinner: false,
          });
        }

        return { ok: false, error: message };
      } finally {
        setDownloadingPdf(false);
      }
    },
    [setDownloadingPdf]
  );

  return {
    loading,
    generating,
    downloadingPdf,
    report,
    reports,
    error,
    generateReport,
    getReportById,
    getReports,
    getResumePdf,
  };
};
