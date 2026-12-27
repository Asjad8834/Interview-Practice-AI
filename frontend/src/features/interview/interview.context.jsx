import { useContext, useState } from "react";
import { AuthContext } from "../auth/auth-context";
import { InterviewContext } from "./interview-context";

const InterviewStateProvider = ({ children }) => {
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [report, setReport] = useState(null);
  const [reports, setReports] = useState([]);
  const [error, setError] = useState(null);

  return (
    <InterviewContext.Provider
      value={{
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
      }}
    >
      {children}
    </InterviewContext.Provider>
  );
};

export const InterviewProvider = ({ children }) => {
  const authContext = useContext(AuthContext);
  const sessionKey = authContext?.user?.id ?? "guest";

  return (
    <InterviewStateProvider key={sessionKey}>{children}</InterviewStateProvider>
  );
};
