const mongoose = require("mongoose");
const pdfParse = require("pdf-parse");
const {
  generateInterviewReport,
  generateResumePdf,
} = require("../services/ai.service");
const interviewReportModel = require("../models/interviewReport.model");

const MAX_JOB_DESCRIPTION_LENGTH = 10000;
const MAX_SELF_DESCRIPTION_LENGTH = 5000;

function normalizeLinkUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim().replace(/[),.;]+$/, "");
  if (!trimmed) return null;

  if (/^(https?:\/\/|mailto:|tel:)/i.test(trimmed)) {
    return trimmed;
  }

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return `mailto:${trimmed}`;
  }

  if (
    /^(?:www\.|linkedin\.com\/|github\.com\/|[a-z0-9-]+\.(?:vercel\.app|netlify\.app|github\.io|dev|io|com|org|me|app|co)(?:\/|$))/i.test(
      trimmed
    )
  ) {
    return `https://${trimmed}`;
  }

  return null;
}

function extractTextLinks(text = "") {
  const found = [];
  const patterns = [
    /https?:\/\/[^\s<>()]+/gi,
    /\b(?:www\.)?(?:linkedin\.com\/in\/[^\s|,;<>()]+|github\.com\/[^\s|,;<>()]+)/gi,
    /\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\.(?:vercel\.app|netlify\.app|github\.io|dev|io|me|app)(?:\/[^\s|,;<>()]*)?/gi,
  ];

  for (const regex of patterns) {
    const matches = String(text).match(regex) || [];
    for (const match of matches) {
      const url = normalizeLinkUrl(match);
      if (url) {
        found.push({ label: match.replace(/^https?:\/\//i, ""), url });
      }
    }
  }

  return found;
}

function deduplicateLinks(links) {
  const map = new Map();

  for (const link of links) {
    const url = normalizeLinkUrl(link?.url);
    if (!url) continue;
    const key = url.toLowerCase().replace(/\/$/, "");
    const label = String(link?.label || "").trim();

    if (!map.has(key)) {
      map.set(key, { label, url });
    } else if (!map.get(key).label && label) {
      map.set(key, { label, url });
    }
  }

  return Array.from(map.values());
}

function isPdfBuffer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
}

async function extractResumeTextAndLinks(buffer) {
  const parser = new pdfParse.PDFParse(Uint8Array.from(buffer));

  try {
    const textResult = await parser.getText();
    const text = textResult?.text || "";

    const annotationLinks = [];
    try {
      const info = await parser.getInfo({ parsePageInfo: true });
      for (const page of info?.pages || []) {
        for (const link of page?.links || []) {
          if (link?.url) {
            annotationLinks.push({
              label: link.text || "",
              url: link.url,
            });
          }
        }
      }
    } catch (linkErr) {
      console.warn("Could not extract PDF link annotations:", linkErr.message);
    }

    const combinedLinks = deduplicateLinks([
      ...annotationLinks,
      ...extractTextLinks(text),
    ]);

    return { text, links: combinedLinks };
  } finally {
    if (typeof parser.destroy === "function") {
      await parser.destroy().catch(() => {});
    }
  }
}

async function generateInterviewReportController(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Resume PDF is required",
      });
    }

    if (!isPdfBuffer(req.file.buffer)) {
      return res.status(400).json({
        success: false,
        message: "Invalid PDF file. Please upload a valid .pdf document.",
      });
    }

    const jobDescription =
      typeof req.body.jobDescription === "string"
        ? req.body.jobDescription.trim()
        : "";
    const selfDescription =
      typeof req.body.selfDescription === "string"
        ? req.body.selfDescription.trim().slice(0, MAX_SELF_DESCRIPTION_LENGTH)
        : "";

    if (!jobDescription) {
      return res.status(400).json({
        success: false,
        message: "Job description is required",
      });
    }

    if (jobDescription.length > MAX_JOB_DESCRIPTION_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Job description must be ${MAX_JOB_DESCRIPTION_LENGTH} characters or fewer.`,
      });
    }

    let resumeText = "";
    let resumeLinks = [];
    try {
      const extracted = await extractResumeTextAndLinks(req.file.buffer);
      resumeText = extracted.text;
      resumeLinks = extracted.links;
    } catch (pdfError) {
      console.warn("PDF extraction failed:", pdfError.message);
      return res.status(400).json({
        success: false,
        message:
          "Could not read this PDF. Please upload a non-password-protected, text-based PDF.",
      });
    }

    if (!resumeText.trim()) {
      return res.status(400).json({
        success: false,
        message:
          "No readable text was found in this PDF. Please upload a text-based PDF rather than a scanned image.",
      });
    }

    const interviewReportByAi = await generateInterviewReport({
      resume: resumeText,
      selfDescription,
      jobDescription,
    });

    const interviewReport = await interviewReportModel.create({
      user: req.user.id,
      resume: resumeText,
      resumeLinks,
      selfDescription,
      jobDescription,
      title: interviewReportByAi.title,
      matchScore: interviewReportByAi.matchScore,
      technicalQuestions: interviewReportByAi.technicalQuestions,
      behavioralQuestions: interviewReportByAi.behavioralQuestions,
      skillGaps: interviewReportByAi.skillGaps,
      preparationPlan: interviewReportByAi.preparationPlan,
    });

    return res.status(201).json({
      success: true,
      message: "Interview Report Generated Successfully",
      interviewReport,
    });
  } catch (error) {
    console.error("INTERVIEW REPORT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to generate interview report right now. Please try again.",
    });
  }
}

async function getInterviewReportByIdController(req, res) {
  try {
    const { interviewId } = req.params;

    if (!mongoose.isValidObjectId(interviewId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interview report ID",
      });
    }

    const interviewReport = await interviewReportModel.findOne({
      _id: interviewId,
      user: req.user.id,
    });

    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "Interview report not found",
      });
    }

    return res.status(200).json({
      success: true,
      interviewReport,
    });
  } catch (error) {
    console.error("Get interview report error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load interview report",
    });
  }
}

async function getAllInterviewReportsController(req, res) {
  try {
    const interviewReports = await interviewReportModel
      .find({ user: req.user.id })
      .sort({ createdAt: -1 })
      .select(
        "-resume -resumeLinks -selfDescription -jobDescription -__v -technicalQuestions -behavioralQuestions -skillGaps -preparationPlan"
      );

    return res.status(200).json({
      success: true,
      interviewReports,
    });
  } catch (error) {
    console.error("Get all interview reports error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load interview reports",
    });
  }
}

/**
 * @description Controller to generate a tailored single-page ATS resume PDF
 * @route POST /api/interview/resume/pdf/:interviewReportId
 * @access private
 */
async function generateResumePdfController(req, res) {
  try {
    const { interviewReportId } = req.params;

    if (!mongoose.isValidObjectId(interviewReportId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid interview report ID",
      });
    }

    const interviewReport = await interviewReportModel.findOne({
      _id: interviewReportId,
      user: req.user.id,
    });

    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "Interview report not found",
      });
    }

    const { resume, resumeLinks, jobDescription, selfDescription } =
      interviewReport;

    const effectiveLinks = deduplicateLinks([
      ...(resumeLinks || []),
      ...extractTextLinks(resume || ""),
    ]);

    const rawPdf = await generateResumePdf({
      resume,
      resumeLinks: effectiveLinks,
      jobDescription,
      selfDescription,
    });

    const pdfBuffer = Buffer.isBuffer(rawPdf) ? rawPdf : Buffer.from(rawPdf);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", pdfBuffer.length);
    res.setHeader(
      "Content-Disposition",
      `inline; filename=resume_${interviewReportId}.pdf`
    );

    return res.end(pdfBuffer);
  } catch (error) {
    console.error("Error generating resume PDF:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to generate resume PDF right now. Please try again.",
    });
  }
}

module.exports = {
  generateInterviewReportController,
  getInterviewReportByIdController,
  getAllInterviewReportsController,
  generateResumePdfController,
};
