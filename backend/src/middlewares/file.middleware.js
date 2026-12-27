const multer = require("multer");

const MAX_FILE_SIZE_BYTES = 3 * 1024 * 1024; // 3MB

const fileFilter = (req, file, cb) => {
  const isPdfMime = file.mimetype === "application/pdf";
  const isPdfExt = file.originalname?.toLowerCase().endsWith(".pdf");

  if (!isPdfMime && !isPdfExt) {
    const err = new Error("Only PDF files (.pdf) are allowed.");
    err.statusCode = 400;
    return cb(err, false);
  }

  return cb(null, true);
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter,
});

module.exports = upload;
