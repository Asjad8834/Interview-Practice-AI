const express = require("express");

const interviewRouter = express.Router();

const authMiddleware = require("../middlewares/auth.middleware");
const interviewController = require("../controllers/interview.controller");
const upload = require("../middlewares/file.middleware");
const { aiLimiter } = require("../middlewares/rateLimit.middleware");

/**
 * @route POST /api/interview/
 * @description Generate new interview report on the user's self description, resume, and job description
 * @access private
 */
interviewRouter.post(
  "/",
  authMiddleware.authUser,
  aiLimiter,
  upload.single("resume"),
  interviewController.generateInterviewReportController
);

/**
 * @route GET /api/interview/report/:interviewId
 * @description Get interview report by interviewId
 * @access private
 */
interviewRouter.get(
  "/report/:interviewId",
  authMiddleware.authUser,
  interviewController.getInterviewReportByIdController
);

/**
 * @route GET /api/interview/reports
 * @description Get all interview reports for the authenticated user
 * @access private
 */
interviewRouter.get(
  "/reports",
  authMiddleware.authUser,
  interviewController.getAllInterviewReportsController
);

/**
 * @route POST /api/interview/resume/pdf/:interviewReportId
 * @description Generate resume PDF based on user self description, resume content, and job description
 * @access private
 */
interviewRouter.post(
  "/resume/pdf/:interviewReportId",
  authMiddleware.authUser,
  aiLimiter,
  interviewController.generateResumePdfController
);

module.exports = interviewRouter;
