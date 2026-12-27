const fs = require("fs");
const { GoogleGenAI } = require("@google/genai");
const { z } = require("zod");
const puppeteer = require("puppeteer");
const {
  structuredResumeJsonSchema,
  buildFallbackResumeData,
  renderAtsResumeHtml,
} = require("./resumeTemplate.service");

const ai = new GoogleGenAI({
  apiKey: process.env.GOOGLE_GENAI_API_KEY,
});

const GEMINI_MODELS = [
  "gemini-3-flash-preview",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
];

const PUPPETEER_ARGS = [
  "--no-sandbox",
  "--disable-setuid-sandbox",
  "--disable-dev-shm-usage",
  "--disable-gpu",
];

// Simple 1-at-a-time async lock to prevent concurrent headless Chrome launches from causing OOM
let pdfLockChain = Promise.resolve();

function withPdfLock(task) {
  const next = pdfLockChain.then(task, task);
  pdfLockChain = next.catch(() => {});
  return next;
}

const interviewReportSchema = z.object({
  title: z.string(),
  matchScore: z.number().min(0).max(100),
  technicalQuestions: z.array(
    z.object({
      question: z.string(),
      intention: z.string(),
      answer: z.string(),
    })
  ),
  behavioralQuestions: z.array(
    z.object({
      question: z.string(),
      intention: z.string(),
      answer: z.string(),
    })
  ),
  skillGaps: z.array(
    z.object({
      skill: z.string(),
      severity: z.enum(["low", "medium", "high"]),
    })
  ),
  preparationPlan: z.array(
    z.object({
      day: z.number(),
      focus: z.string(),
      tasks: z.array(z.string()),
    })
  ),
});

const interviewReportJsonSchema = {
  type: "object",
  properties: {
    title: {
      type: "string",
      description:
        "The exact job title from the job description. For example: Backend Engineer.",
    },
    matchScore: {
      type: "number",
      minimum: 0,
      maximum: 100,
      description:
        "A realistic percentage score representing how well the candidate matches the job.",
    },
    technicalQuestions: {
      type: "array",
      description:
        "Technical interview questions specifically tailored to the candidate and job description.",
      items: {
        type: "object",
        properties: {
          question: {
            type: "string",
            description: "A realistic technical interview question.",
          },
          intention: {
            type: "string",
            description: "What the interviewer is trying to evaluate.",
          },
          answer: {
            type: "string",
            description:
              "A detailed interview-ready answer. Include relevant technical concepts, examples, tradeoffs, and reasoning.",
          },
        },
        required: ["question", "intention", "answer"],
      },
    },
    behavioralQuestions: {
      type: "array",
      description:
        "Behavioral and situational interview questions tailored to the candidate.",
      items: {
        type: "object",
        properties: {
          question: {
            type: "string",
            description: "A behavioral or situational interview question.",
          },
          intention: {
            type: "string",
            description: "What the interviewer is trying to evaluate.",
          },
          answer: {
            type: "string",
            description:
              "An interview-ready answer based on the candidate's actual experience. Use STAR where appropriate.",
          },
        },
        required: ["question", "intention", "answer"],
      },
    },
    skillGaps: {
      type: "array",
      description:
        "Important genuine skills that are missing or insufficiently demonstrated for the job.",
      items: {
        type: "object",
        properties: {
          skill: {
            type: "string",
            description: "The missing or weak skill.",
          },
          severity: {
            type: "string",
            enum: ["low", "medium", "high"],
            description: "How important the skill gap is for the target role.",
          },
        },
        required: ["skill", "severity"],
      },
    },
    preparationPlan: {
      type: "array",
      description: "A customized 14-day interview preparation plan.",
      items: {
        type: "object",
        properties: {
          day: {
            type: "integer",
            description: "Preparation day number from 1 to 14.",
          },
          focus: {
            type: "string",
            description: "The primary focus for that day.",
          },
          tasks: {
            type: "array",
            description: "Concrete tasks to complete that day.",
            items: { type: "string" },
          },
        },
        required: ["day", "focus", "tasks"],
      },
    },
  },
  required: [
    "title",
    "matchScore",
    "technicalQuestions",
    "behavioralQuestions",
    "skillGaps",
    "preparationPlan",
  ],
};

function stripJsonFences(rawText) {
  if (!rawText || typeof rawText !== "string") return "";
  return rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

async function callGeminiJsonWithFallback({
  prompt,
  responseJsonSchema,
  validate,
  label,
}) {
  const maxRetriesPerModel = 2;
  let lastError = null;

  for (const model of GEMINI_MODELS) {
    for (let attempt = 0; attempt <= maxRetriesPerModel; attempt++) {
      try {
        console.log(
          `Gemini ${label} [${model}] attempt ${attempt + 1}/${maxRetriesPerModel + 1}`
        );

        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseJsonSchema,
          },
        });

        const cleaned = stripJsonFences(response?.text);
        if (!cleaned) {
          throw new Error(`Model ${model} returned an empty response`);
        }

        const parsed = JSON.parse(cleaned);
        const validated = validate(parsed);

        if (validated) {
          console.log(`Gemini ${label} succeeded via ${model}`);
          return validated;
        }

        throw new Error(`Model ${model} response failed schema validation`);
      } catch (error) {
        lastError = error;
        const status = error?.status || error?.code;

        console.error(`Gemini ${label} failed [${model}] (${attempt + 1}):`, {
          status,
          message: error?.message,
        });

        const isTransient =
          status === 503 ||
          status === 429 ||
          status === 500 ||
          status === 504;

        if (!isTransient || attempt === maxRetriesPerModel) {
          break;
        }

        const delay = Math.pow(2, attempt) * 1500;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError || new Error(`All Gemini models failed for ${label}`);
}

async function generateInterviewReport({
  resume,
  selfDescription,
  jobDescription,
}) {
  if (!resume) {
    throw new Error("Resume is required");
  }

  if (!jobDescription) {
    throw new Error("Job description is required");
  }

  const prompt = `
You are an expert technical interviewer, hiring manager, and career coach.

Analyze the candidate against the provided job description.

IMPORTANT:
You MUST return ONLY valid JSON matching the provided schema.
Do NOT return markdown or explanations outside the JSON.
Do NOT change field names or convert objects into strings.

The title MUST be the job title from the job description.

Generate:
- 8 technical questions (each with question, intention, detailed interview-ready answer)
- 6 behavioral questions (each with question, intention, STAR-structured answer)
- 5 genuine skill gaps (each with skill and severity: low | medium | high)
- exactly 14 preparation-plan days (each with day, focus, concrete tasks)

Use the candidate's actual resume and experience. Do not invent experience.

==================================================
RESUME
==================================================
${resume}

==================================================
SELF DESCRIPTION
==================================================
${selfDescription || "N/A"}

==================================================
JOB DESCRIPTION
==================================================
${jobDescription}
`;

  return callGeminiJsonWithFallback({
    prompt,
    responseJsonSchema: interviewReportJsonSchema,
    label: "interview report",
    validate: (parsed) => {
      const result = interviewReportSchema.safeParse(parsed);
      return result.success ? result.data : null;
    },
  });
}

function getBrowserLaunchCandidates() {
  const candidates = [];
  const seenPaths = new Set();

  const addPath = (label, filePath) => {
    if (typeof filePath !== "string" || !filePath || seenPaths.has(filePath)) {
      return;
    }
    try {
      if (fs.existsSync(filePath)) {
        seenPaths.add(filePath);
        candidates.push({ label, options: { executablePath: filePath } });
      }
    } catch {
      // Ignore inaccessible candidate paths
    }
  };

  addPath("PUPPETEER_EXECUTABLE_PATH", process.env.PUPPETEER_EXECUTABLE_PATH);

  try {
    addPath("Puppeteer managed Chrome", puppeteer.executablePath());
  } catch {
    // Managed binary not configured/installed
  }

  const localAppData = process.env.LOCALAPPDATA || "";
  const systemPaths =
    process.platform === "win32"
      ? [
          ["Google Chrome (Program Files)", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"],
          ["Google Chrome (Program Files x86)", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"],
          ["Google Chrome (LocalAppData)", `${localAppData}\\Google\\Chrome\\Application\\chrome.exe`],
          ["Microsoft Edge (Program Files x86)", "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"],
          ["Microsoft Edge (Program Files)", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"],
          ["Microsoft Edge (LocalAppData)", `${localAppData}\\Microsoft\\Edge\\Application\\msedge.exe`],
          ["Brave Browser", "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"],
        ]
      : process.platform === "darwin"
        ? [
            ["Google Chrome (macOS)", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
            ["Microsoft Edge (macOS)", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"],
            ["Chromium (macOS)", "/Applications/Chromium.app/Contents/MacOS/Chromium"],
          ]
        : [
            ["Google Chrome Stable (Linux)", "/usr/bin/google-chrome-stable"],
            ["Google Chrome (Linux)", "/usr/bin/google-chrome"],
            ["Chromium Browser (Linux)", "/usr/bin/chromium-browser"],
            ["Chromium (Linux)", "/usr/bin/chromium"],
          ];

  for (const [label, browserPath] of systemPaths) {
    addPath(label, browserPath);
  }

  candidates.push({ label: "Puppeteer chrome channel", options: { channel: "chrome" } });
  candidates.push({ label: "Puppeteer msedge channel", options: { channel: "msedge" } });
  candidates.push({ label: "Puppeteer default", options: {} });

  return candidates;
}

async function launchBrowserWithFallback() {
  const candidates = getBrowserLaunchCandidates();
  const launchErrors = [];

  for (const candidate of candidates) {
    try {
      const browser = await puppeteer.launch({
        headless: true,
        args: PUPPETEER_ARGS,
        timeout: 30000,
        ...candidate.options,
      });
      console.log(`Puppeteer launched using: ${candidate.label}`);
      return browser;
    } catch (error) {
      launchErrors.push(`${candidate.label}: ${error.message}`);
    }
  }

  throw new Error(
    `No compatible Chrome/Edge/Chromium browser could be launched. Tried: ${launchErrors.slice(0, 3).join(" | ")}`
  );
}

async function generatePdfFromHtml(htmlContent) {
  return withPdfLock(async () => {
    let browser;

    try {
      console.log("Starting Puppeteer PDF generation...");

      browser = await launchBrowserWithFallback();
      const page = await browser.newPage();

      // Block outbound network requests inside headless Chrome (prevents SSRF & network hangs)
      await page.setRequestInterception(true);
      page.on("request", (req) => {
        const url = req.url();
        if (url.startsWith("about:") || url.startsWith("data:")) {
          req.continue();
        } else {
          req.abort();
        }
      });

      // Match A4 printable area (210mm x 297mm minus 0.46in L/R & 0.36in T/B margins at 96 DPI)
      await page.setViewport({ width: 702, height: 1050, deviceScaleFactor: 1 });

      await page.setContent(htmlContent, {
        waitUntil: "domcontentloaded",
        timeout: 30000,
      });

      await Promise.race([
        page.evaluate(async () => {
          if (document.fonts) {
            await document.fonts.ready;
          }
        }),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);

      // Bidirectional auto-fit: fill the entire A4 printable area (~1044px) with equal top/bottom margins
      await page.evaluate(() => {
        const PRINTABLE_HEIGHT = 1044;
        const TARGET_MIN_HEIGHT = 1028;
        const MAX_HEIGHT = 1046;
        const root = document.querySelector(".resume-root") || document.body;
        const docStyle = document.documentElement.style;

        const getHeight = () => Math.ceil(root.getBoundingClientRect().height);

        // Case 1: Overflow — tighten spacing & font size smoothly to stay on 1 page
        if (getHeight() > MAX_HEIGHT) {
          docStyle.setProperty("--section-gap", "5.5pt");
          docStyle.setProperty("--section-title-gap", "3.5pt");
          docStyle.setProperty("--block-gap", "3pt");
          docStyle.setProperty("--bullet-gap", "0.8pt");
          docStyle.setProperty("--line-height", "1.24");

          const shrinkFonts = [9.1, 8.8, 8.5, 8.2, 7.9];
          for (const pt of shrinkFonts) {
            if (getHeight() <= MAX_HEIGHT) break;
            docStyle.setProperty("--font-size", `${pt}pt`);
            docStyle.setProperty("--line-height", pt <= 8.5 ? "1.19" : "1.22");
            docStyle.setProperty("--section-gap", "5pt");
            docStyle.setProperty("--block-gap", "2.5pt");
          }

          const currentHeight = getHeight();
          if (currentHeight > MAX_HEIGHT) {
            const scale = Math.max(0.75, (MAX_HEIGHT - 6) / currentHeight);
            document.body.style.zoom = String(scale);
          }
          return;
        }

        // Case 2: Underfill — grow typography & spacing smoothly to fill the full A4 page
        if (getHeight() < TARGET_MIN_HEIGHT) {
          let fontPt = 9.4;
          let lineHeight = 1.32;
          let sectionGap = 7.5;
          let sectionTitleGap = 4.5;
          let blockGap = 4.5;
          let bulletGap = 1.5;
          let headerGap = 6;

          const applyTokens = () => {
            docStyle.setProperty("--font-size", `${fontPt.toFixed(2)}pt`);
            docStyle.setProperty("--line-height", lineHeight.toFixed(2));
            docStyle.setProperty("--section-gap", `${sectionGap.toFixed(1)}pt`);
            docStyle.setProperty(
              "--section-title-gap",
              `${sectionTitleGap.toFixed(1)}pt`
            );
            docStyle.setProperty("--block-gap", `${blockGap.toFixed(1)}pt`);
            docStyle.setProperty("--bullet-gap", `${bulletGap.toFixed(1)}pt`);
            docStyle.setProperty("--header-gap", `${headerGap.toFixed(1)}pt`);
          };

          for (let step = 0; step < 12; step++) {
            if (getHeight() >= TARGET_MIN_HEIGHT) break;
            const prev = {
              fontPt,
              lineHeight,
              sectionGap,
              sectionTitleGap,
              blockGap,
              bulletGap,
              headerGap,
            };

            fontPt = Math.min(10.6, fontPt + 0.12);
            lineHeight = Math.min(1.46, lineHeight + 0.014);
            sectionGap = Math.min(14, sectionGap + 0.6);
            sectionTitleGap = Math.min(6.5, sectionTitleGap + 0.2);
            blockGap = Math.min(8.5, blockGap + 0.4);
            bulletGap = Math.min(3.5, bulletGap + 0.18);
            headerGap = Math.min(11, headerGap + 0.45);
            applyTokens();

            if (getHeight() > MAX_HEIGHT) {
              ({
                fontPt,
                lineHeight,
                sectionGap,
                sectionTitleGap,
                blockGap,
                bulletGap,
                headerGap,
              } = prev);
              applyTokens();
              break;
            }
          }

          for (let step = 0; step < 24; step++) {
            if (getHeight() >= TARGET_MIN_HEIGHT) break;
            const prev = { sectionGap, blockGap, bulletGap, headerGap };

            sectionGap = Math.min(26, sectionGap + 0.9);
            blockGap = Math.min(14, blockGap + 0.5);
            bulletGap = Math.min(5.5, bulletGap + 0.25);
            headerGap = Math.min(16, headerGap + 0.5);
            applyTokens();

            if (getHeight() > MAX_HEIGHT) {
              ({ sectionGap, blockGap, bulletGap, headerGap } = prev);
              applyTokens();
              break;
            }
          }

          if (getHeight() < PRINTABLE_HEIGHT) {
            root.style.minHeight = `${PRINTABLE_HEIGHT}px`;
            root.style.display = "flex";
            root.style.flexDirection = "column";
            root.style.justifyContent = "space-between";
            docStyle.setProperty("--section-gap", "0pt");
            docStyle.setProperty("--header-gap", "0pt");
          }
        }
      });

      const pdfBytes = await page.pdf({
        format: "A4",
        preferCSSPageSize: true,
        printBackground: true,
        pageRanges: "1",
      });

      const pdfBuffer = Buffer.isBuffer(pdfBytes)
        ? pdfBytes
        : Buffer.from(pdfBytes);

      if (
        pdfBuffer.length < 100 ||
        pdfBuffer.subarray(0, 5).toString("ascii") !== "%PDF-"
      ) {
        throw new Error("Generated PDF output was invalid or empty.");
      }

      console.log(`PDF generated successfully (${pdfBuffer.length} bytes)`);
      return pdfBuffer;
    } finally {
      if (browser) {
        await browser.close().catch(() => {});
        console.log("Browser closed");
      }
    }
  });
}

async function generateResumePdf({
  selfDescription,
  resume,
  resumeLinks = [],
  jobDescription,
}) {
  if (!resume) {
    throw new Error("Resume is required");
  }

  if (!jobDescription) {
    throw new Error("Job description is required");
  }

  const formattedLinks =
    resumeLinks.length > 0
      ? resumeLinks
          .map(
            (l, idx) =>
              `${idx + 1}. ${l.label ? `[${l.label}] ` : ""}${l.url}`
          )
          .join("\n")
      : "None explicitly extracted; preserve any URLs present in the resume text.";

  const prompt = `You are an expert ATS resume writer and technical recruiter.
Rewrite and tailor the candidate's resume for the target job description so it fits cleanly on ONE single A4 page with high ATS keyword alignment and natural, human-sounding impact bullets.

STRICT RULES:
1. Return ONLY valid JSON matching the provided schema.
2. NEVER invent fake employers, degrees, dates, projects, or metrics — only reframe and sharpen what is genuinely supported by the candidate's resume and self-description.
3. PRESERVE EVERY SINGLE ORIGINAL LINK verbatim (Email, Phone, LinkedIn, GitHub profile, Portfolio, project GitHub/live demo links, certification links). Put profile links in contact.links[] and project links in each matching project's links[]. NEVER drop, alter, or fabricate URLs.
4. Aim to fill ONE full A4 page cleanly (~90–95% of the page, avoiding large empty whitespace at the bottom while never spilling onto page 2):
   - Summary: 2-3 substantive, role-tailored sentences.
   - Skills: 4-5 well-organized categorized lines prioritized by the job description.
   - Work Experience: 3-4 detailed, quantified action-verb bullets per role.
   - Projects: include all relevant projects from the resume (up to 3), 2-3 rich impact bullets each, with italic tech stack and preserved links (e.g. GitHub).
   - Certifications: include all certifications present in the original resume.

==================================================
CANDIDATE ORIGINAL RESUME
==================================================
${resume}

==================================================
EXTRACTED ORIGINAL LINKS (MUST PRESERVE VERBATIM)
==================================================
${formattedLinks}

==================================================
CANDIDATE SELF DESCRIPTION
==================================================
${selfDescription || "Not provided"}

==================================================
TARGET JOB DESCRIPTION
==================================================
${jobDescription}
`;

  let resumeData = null;

  try {
    resumeData = await callGeminiJsonWithFallback({
      prompt,
      responseJsonSchema: structuredResumeJsonSchema,
      label: "structured resume",
      validate: (parsed) =>
        parsed && typeof parsed === "object" && parsed.fullName ? parsed : null,
    });
  } catch (error) {
    console.warn(
      "All Gemini models failed for structured resume; using deterministic fallback:",
      error?.message
    );
  }

  if (!resumeData) {
    resumeData = buildFallbackResumeData({
      resume,
      selfDescription,
      resumeLinks,
    });
  }

  const htmlContent = renderAtsResumeHtml(resumeData, resumeLinks);
  const pdfBuffer = await generatePdfFromHtml(htmlContent);
  return pdfBuffer;
}

module.exports = {
  generateInterviewReport,
  generateResumePdf,
  generatePdfFromHtml,
};
