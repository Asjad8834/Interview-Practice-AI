import { getAllInterviewReports, generateInterviewReport, getInterviewReportById, generateResumePdf } from "../services/interview.api"
import { useContext, useEffect } from "react"
import { InterviewContext } from "../interview.context"
import { useParams } from "react-router"


export const useInterview = () => {

    const context = useContext(InterviewContext)
    const { interviewId } = useParams()

    if (!context) {
        throw new Error("useInterview must be used within an InterviewProvider")
    }

    const { loading, setLoading, report, setReport, reports, setReports } = context

    const generateReport = async ({ jobDescription, selfDescription, resumeFile }) => {
        setLoading(true)
        let response = null
        try {
            response = await generateInterviewReport({ jobDescription, selfDescription, resumeFile })
            setReport(response.interviewReport)
        } catch (error) {
            console.log(error)
        } finally {
            setLoading(false)
        }

        return response.interviewReport
    }

    const getReportById = async (interviewId) => {
        setLoading(true)
        let response = null
        try {
            response = await getInterviewReportById(interviewId)
            setReport(response.interviewReport)
        } catch (error) {
            console.log(error)
        } finally {
            setLoading(false)
        }
        return response.interviewReport
    }

    const getReports = async () => {
        setLoading(true)
        let response = null
        try {
            response = await getAllInterviewReports()
            setReports(response.interviewReports)
        } catch (error) {
            console.log(error)
        } finally {
            setLoading(false)
        }

        return response.interviewReports
    }

    const getResumePdf = async (interviewReportId) => {
    setLoading(true);

    // Open the new tab immediately while still inside
    // the user's click event.
    const pdfWindow = window.open("", "_blank");

    try {
        if (!pdfWindow) {
            throw new Error(
                "Popup was blocked. Please allow popups for this site."
            );
        }

        // Show something while the PDF is being generated.
        pdfWindow.document.write(`
            <!DOCTYPE html>
            <html>
                <head>
                    <title>Generating Resume...</title>
                    <style>
                        body {
                            margin: 0;
                            height: 100vh;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            background: #0f1117;
                            color: white;
                            font-family: Arial, sans-serif;
                        }

                        .container {
                            text-align: center;
                        }

                        .spinner {
                            width: 40px;
                            height: 40px;
                            margin: 0 auto 20px;
                            border: 4px solid #333;
                            border-top: 4px solid #ff1493;
                            border-radius: 50%;
                            animation: spin 1s linear infinite;
                        }

                        @keyframes spin {
                            to {
                                transform: rotate(360deg);
                            }
                        }

                        h2 {
                            margin-bottom: 8px;
                        }

                        p {
                            color: #aaa;
                        }
                    </style>
                </head>

                <body>
                    <div class="container">
                        <div class="spinner"></div>

                        <h2>Generating your resume...</h2>

                        <p>
                            Please wait while your personalized resume is created.
                        </p>
                    </div>
                </body>
            </html>
        `);

        pdfWindow.document.close();

        // Generate the PDF.
        const response = await generateResumePdf({
            interviewReportId,
        });

        // Convert response to PDF Blob.
        const blob = new Blob([response], {
            type: "application/pdf",
        });

        // Create temporary PDF URL.
        const url = window.URL.createObjectURL(blob);

        // Navigate the already-opened tab to the PDF.
        pdfWindow.location.href = url;

        // Keep the Blob URL alive long enough for the PDF
        // viewer to load.
        setTimeout(() => {
            window.URL.revokeObjectURL(url);
        }, 60000);

    } catch (error) {

        console.error(
            "Error generating resume PDF:",
            error
        );

        // If the new tab was successfully opened,
        // show the error there instead of leaving it blank.
        if (pdfWindow && !pdfWindow.closed) {

            pdfWindow.document.body.innerHTML = `
                <div style="
                    font-family: Arial, sans-serif;
                    padding: 40px;
                    text-align: center;
                ">
                    <h2>Unable to generate resume</h2>

                    <p>
                        Something went wrong while generating
                        your resume. Please try again.
                    </p>
                </div>
            `;
        }

        throw error;

    } finally {
        setLoading(false);
    }
};

    useEffect(() => {
        if (interviewId) {
            getReportById(interviewId)
        } else {
            getReports()
        }
    }, [ interviewId ])

    return { loading, report, reports, generateReport, getReportById, getReports, getResumePdf }

}