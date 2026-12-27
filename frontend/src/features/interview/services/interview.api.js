import api from "../../../services/api";

export const generateInterviewReport = async ({
  jobDescription,
  selfDescription,
  resumeFile,
}) => {
  const formData = new FormData();

  formData.append("jobDescription", jobDescription);
  formData.append("selfDescription", selfDescription || "");

  if (resumeFile) {
    formData.append("resume", resumeFile);
  }

  const { data } = await api.post("/interview", formData);
  return data;
};

export const getInterviewReportById = async (interviewId) => {
  const { data } = await api.get(`/interview/report/${interviewId}`);
  return data;
};

export const getAllInterviewReports = async () => {
  const { data } = await api.get("/interview/reports");
  return data;
};

export const generateResumePdf = async ({ interviewReportId }) => {
  try {
    const response = await api.post(
      `/interview/resume/pdf/${interviewReportId}`,
      null,
      { responseType: "blob" }
    );

    return response.data;
  } catch (error) {
    if (error.response?.data instanceof Blob) {
      try {
        const text = await error.response.data.text();
        const parsed = JSON.parse(text);
        if (parsed?.message) {
          throw new Error(parsed.message, { cause: error });
        }
      } catch (parseErr) {
        if (parseErr instanceof Error && parseErr.name !== "SyntaxError") {
          throw parseErr;
        }
      }
    }

    throw error;
  }
};
