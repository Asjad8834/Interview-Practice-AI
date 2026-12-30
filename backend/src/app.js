const express = require("express");
const cookieParser = require("cookie-parser");
const morgan = require("morgan");
const cors = require("cors");
const multer = require("multer");

const authRouter = require("./routes/auth.routes");
const interviewRouter = require("./routes/interview.routes");
const adminRouter = require("./routes/admin.routes");
const notificationRouter = require("./routes/notification.routes");
const { globalApiLimiter } = require("./middlewares/rateLimit.middleware");

const app = express();

// Security hardening
app.disable("x-powered-by");
app.set("trust proxy", true);

app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  next();
});

// Core middlewares
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use(cookieParser());
app.use(morgan("dev"));

const allowedOrigins = [
  "http://localhost:5173",
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  })
);

// Global API rate limit across all /api/* routes
app.use("/api", globalApiLimiter);

// Routes
app.use("/api/auth", authRouter);
app.use("/api/interview", interviewRouter);
app.use("/api/admin", adminRouter);
app.use("/api/notifications", notificationRouter);

// Health check
app.get("/", (req, res) => {
  res.status(200).send("Welcome to Interview Prep AI");
});

// Unknown API routes -> JSON 404
app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

// Centralized error handler (Multer, malformed JSON, operational & unexpected errors)
app.use((err, req, res, _next) => {
  void _next;

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        success: false,
        message: "Resume file must be 3MB or smaller.",
      });
    }
    return res.status(400).json({
      success: false,
      message: err.message || "File upload error.",
    });
  }

  if (err?.type === "entity.parse.failed" || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request body.",
    });
  }

  if (err?.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
  }

  console.error("Unhandled server error:", err);

  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
});

module.exports = app;
