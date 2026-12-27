const structuredResumeJsonSchema = {
  type: "object",
  properties: {
    fullName: {
      type: "string",
      description: "Candidate's full name.",
    },
    contact: {
      type: "object",
      properties: {
        email: { type: "string", description: "Email address (if present)." },
        phone: { type: "string", description: "Phone number (if present)." },
        location: {
          type: "string",
          description: "City/Country location (only if present in resume).",
        },
        links: {
          type: "array",
          description:
            "All profile links from the resume (LinkedIn, GitHub, Portfolio, Website, etc.) preserving exact URLs.",
          items: {
            type: "object",
            properties: {
              label: {
                type: "string",
                description:
                  "Short label like LinkedIn, GitHub, Portfolio, Website.",
              },
              displayText: {
                type: "string",
                description:
                  "Clean display text without https://, e.g. linkedin.com/in/username or github.com/username.",
              },
              url: {
                type: "string",
                description:
                  "Exact clickable URL preserved verbatim from the candidate's resume.",
              },
            },
            required: ["label", "displayText", "url"],
          },
        },
      },
    },
    summary: {
      type: "string",
      description:
        "Concise 2-3 sentence ATS-tailored professional summary aligned to the target job description using only truthful facts from the candidate's profile.",
    },
    education: {
      type: "array",
      items: {
        type: "object",
        properties: {
          institution: { type: "string" },
          degree: { type: "string" },
          grade: {
            type: "string",
            description: "CGPA, GPA, or percentage if present (e.g. CGPA: 8.02).",
          },
          date: {
            type: "string",
            description: "Graduation year or date range (e.g. 2026 or 2022 – 2026).",
          },
        },
        required: ["institution"],
      },
    },
    skills: {
      type: "array",
      description: "Categorized technical and domain skills tailored to the JD.",
      items: {
        type: "object",
        properties: {
          category: {
            type: "string",
            description: "Category name, e.g. Languages, Backend, Frontend & Databases, Tools.",
          },
          items: {
            type: "string",
            description: "Comma-separated skills in that category.",
          },
        },
        required: ["category", "items"],
      },
    },
    experience: {
      type: "array",
      items: {
        type: "object",
        properties: {
          role: { type: "string" },
          company: { type: "string" },
          location: { type: "string" },
          date: { type: "string" },
          bullets: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["role", "company", "bullets"],
      },
    },
    projects: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          subtitle: {
            type: "string",
            description: "Short tagline or descriptor if present.",
          },
          badge: {
            type: "string",
            description: "Optional italic highlight like Patent Published.",
          },
          techStack: {
            type: "string",
            description: "Comma-separated technologies used.",
          },
          date: { type: "string" },
          links: {
            type: "array",
            description:
              "Clickable links for this project (GitHub, Live Demo, Paper, etc.) using exact URLs from the original resume.",
            items: {
              type: "object",
              properties: {
                label: { type: "string" },
                url: { type: "string" },
              },
              required: ["label", "url"],
            },
          },
          bullets: {
            type: "array",
            items: { type: "string" },
          },
        },
        required: ["name", "bullets"],
      },
    },
    certifications: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          url: { type: "string" },
        },
        required: ["name"],
      },
    },
  },
  required: ["fullName", "contact", "summary", "education", "skills"],
};

function escapeHtml(value = "") {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeHref(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const cleaned = rawUrl.trim().replace(/[),.;]+$/, "");
  if (!cleaned) return "";

  if (/^(https?:\/\/|mailto:|tel:)/i.test(cleaned)) {
    return cleaned;
  }

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
    return `mailto:${cleaned}`;
  }

  return `https://${cleaned}`;
}

function stripProtocol(url = "") {
  return String(url)
    .replace(/^https?:\/\/(www\.)?/i, "")
    .replace(/^mailto:/i, "")
    .replace(/\/$/, "");
}

function classifyLink(url = "", label = "") {
  const lowerUrl = url.toLowerCase();
  const lowerLabel = label.toLowerCase();

  if (lowerUrl.startsWith("mailto:")) return { kind: "email", label: "Email" };
  if (lowerUrl.startsWith("tel:")) return { kind: "phone", label: "Phone" };
  if (lowerUrl.includes("linkedin.com")) {
    return { kind: "contact", label: "LinkedIn" };
  }
  if (lowerUrl.includes("github.com")) {
    const pathParts = stripProtocol(url).split("/").filter(Boolean);
    // github.com/username -> profile link; github.com/username/repo -> project link
    if (pathParts.length <= 2) {
      return { kind: "contact", label: "GitHub" };
    }
    return { kind: "project", label: label || "GitHub", repoSlug: pathParts[2] };
  }
  if (
    lowerLabel.includes("portfolio") ||
    lowerUrl.includes("portfolio") ||
    lowerUrl.includes("vercel.app") ||
    lowerUrl.includes("netlify.app") ||
    lowerUrl.includes("github.io")
  ) {
    return { kind: "contact", label: label || "Portfolio" };
  }

  return { kind: "other", label: label || "Link" };
}

function ensureOriginalLinksPreserved(resumeData, originalLinks = []) {
  const data = {
    ...resumeData,
    contact: {
      email: resumeData?.contact?.email || "",
      phone: resumeData?.contact?.phone || "",
      location: resumeData?.contact?.location || "",
      links: Array.isArray(resumeData?.contact?.links)
        ? resumeData.contact.links
            .filter((l) => l && l.url)
            .map((l) => ({
              label: l.label || classifyLink(l.url).label,
              displayText: l.displayText || stripProtocol(l.url),
              url: normalizeHref(l.url),
            }))
        : [],
    },
    projects: Array.isArray(resumeData?.projects)
      ? resumeData.projects.map((p) => ({
          ...p,
          links: Array.isArray(p?.links)
            ? p.links
                .filter((l) => l && l.url)
                .map((l) => ({
                  label: l.label || "Link",
                  url: normalizeHref(l.url),
                }))
            : [],
        }))
      : [],
    certifications: Array.isArray(resumeData?.certifications)
      ? resumeData.certifications.map((c) =>
          typeof c === "string"
            ? { name: c, url: "" }
            : { name: c?.name || "", url: c?.url ? normalizeHref(c.url) : "" }
        )
      : [],
  };

  // Track every URL already placed in the resume
  const usedUrls = new Set();
  const registerUrl = (url) => {
    const norm = normalizeHref(url).toLowerCase().replace(/\/$/, "");
    if (norm) usedUrls.add(norm);
  };

  if (data.contact.email) registerUrl(`mailto:${data.contact.email}`);
  data.contact.links.forEach((l) => registerUrl(l.url));
  data.projects.forEach((p) => p.links.forEach((l) => registerUrl(l.url)));
  data.certifications.forEach((c) => {
    if (c.url) registerUrl(c.url);
  });

  // Restore any original links that the model accidentally omitted
  for (const rawLink of originalLinks || []) {
    const href = normalizeHref(rawLink?.url);
    if (!href) continue;
    const key = href.toLowerCase().replace(/\/$/, "");
    if (usedUrls.has(key)) continue;

    const info = classifyLink(href, rawLink?.label || "");

    if (info.kind === "email") {
      if (!data.contact.email) {
        data.contact.email = stripProtocol(href);
        usedUrls.add(key);
      }
      continue;
    }

    if (info.kind === "phone") {
      if (!data.contact.phone) {
        data.contact.phone = href.replace(/^tel:/i, "");
        usedUrls.add(key);
      }
      continue;
    }

    if (info.kind === "project" && data.projects.length > 0) {
      const slug = (info.repoSlug || "").toLowerCase().replace(/[-_]/g, "");
      const matchedProject = data.projects.find((proj) => {
        const hay = `${proj.name || ""} ${proj.subtitle || ""}`
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "");
        return slug && (hay.includes(slug) || slug.includes(hay.slice(0, 6)));
      });

      if (matchedProject) {
        matchedProject.links.push({ label: info.label || "GitHub", url: href });
        usedUrls.add(key);
        continue;
      }
    }

    if (info.kind === "contact") {
      data.contact.links.push({
        label: info.label,
        displayText: stripProtocol(href),
        url: href,
      });
      usedUrls.add(key);
    }
  }

  return data;
}

function buildFallbackResumeData({ resume, selfDescription, resumeLinks = [] }) {
  const lines = String(resume || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const fullName = lines[0] || "Candidate Resume";
  const emailMatch = String(resume || "").match(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/
  );
  const phoneMatch = String(resume || "").match(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}/
  );

  const data = {
    fullName,
    contact: {
      email: emailMatch ? emailMatch[0] : "",
      phone: phoneMatch ? phoneMatch[0].trim() : "",
      location: "",
      links: [],
    },
    summary:
      selfDescription ||
      lines.slice(1, 4).join(" ").slice(0, 320) ||
      "Results-driven professional aligned to the target role.",
    education: [],
    skills: [],
    experience: [
      {
        role: "Professional Background",
        company: "",
        date: "",
        bullets: lines.slice(1, 18),
      },
    ],
    projects: [],
    certifications: [],
  };

  return ensureOriginalLinksPreserved(data, resumeLinks);
}

function renderContactRows(contact) {
  const row1 = [];
  const row2 = [];

  if (contact.email) {
    const emailHref = normalizeHref(contact.email);
    row1.push(
      `Email: <a href="${escapeHtml(emailHref)}">${escapeHtml(contact.email)}</a>`
    );
  }

  if (contact.phone) {
    const telHref = `tel:${contact.phone.replace(/[^\d+]/g, "")}`;
    row1.push(
      `Phone: <a href="${escapeHtml(telHref)}">${escapeHtml(contact.phone)}</a>`
    );
  }

  if (contact.location) {
    row1.push(escapeHtml(contact.location));
  }

  const links = contact.links || [];
  links.forEach((link, idx) => {
    const href = normalizeHref(link.url);
    if (!href) return;
    const labelPrefix = link.label ? `${escapeHtml(link.label)}: ` : "";
    const text = escapeHtml(link.displayText || stripProtocol(href));
    const html = `${labelPrefix}<a href="${escapeHtml(href)}">${text}</a>`;

    if (row1.length < 3 && idx === 0) {
      row1.push(html);
    } else {
      row2.push(html);
    }
  });

  const rows = [];
  if (row1.length > 0) {
    rows.push(`<div class="contact-line">${row1.join('<span class="sep"> | </span>')}</div>`);
  }
  if (row2.length > 0) {
    rows.push(`<div class="contact-line">${row2.join('<span class="sep"> | </span>')}</div>`);
  }

  return rows.join("\n");
}

function renderAtsResumeHtml(rawResumeData, originalLinks = []) {
  const data = ensureOriginalLinksPreserved(rawResumeData, originalLinks);

  const summarySection = data.summary
    ? `<section class="section">
        <h2 class="section-title">Summary</h2>
        <p class="summary-text">${escapeHtml(data.summary)}</p>
      </section>`
    : "";

  const educationItems = (data.education || [])
    .filter((e) => e?.institution)
    .map((edu) => {
      const parts = [`<strong>${escapeHtml(edu.institution)}</strong>`];
      if (edu.degree) parts.push(escapeHtml(edu.degree));
      if (edu.grade) parts.push(escapeHtml(edu.grade));

      return `<div class="entry-row education-row">
        <div class="entry-left">${parts.join('<span class="sep"> | </span>')}</div>
        ${edu.date ? `<div class="entry-date">${escapeHtml(edu.date)}</div>` : ""}
      </div>`;
    })
    .join("\n");

  const educationSection = educationItems
    ? `<section class="section">
        <h2 class="section-title">Education</h2>
        ${educationItems}
      </section>`
    : "";

  const skillItems = (data.skills || [])
    .filter((s) => s?.category && s?.items)
    .map(
      (s) =>
        `<div class="skill-row"><strong>${escapeHtml(s.category)}:</strong> ${escapeHtml(s.items)}</div>`
    )
    .join("\n");

  const skillsSection = skillItems
    ? `<section class="section">
        <h2 class="section-title">Skills</h2>
        ${skillItems}
      </section>`
    : "";

  const experienceItems = (data.experience || [])
    .filter((exp) => exp?.role || exp?.company)
    .map((exp) => {
      const titleParts = [exp.role, exp.company].filter(Boolean);
      const heading = titleParts.map((t) => escapeHtml(t)).join(" &mdash; ");
      const locationHtml = exp.location
        ? `<span class="muted"> (${escapeHtml(exp.location)})</span>`
        : "";
      const bulletsHtml = (exp.bullets || [])
        .filter(Boolean)
        .map((b) => `<li>${escapeHtml(b)}</li>`)
        .join("\n");

      return `<div class="block">
        <div class="entry-row">
          <div class="entry-left"><strong>${heading}</strong>${locationHtml}</div>
          ${exp.date ? `<div class="entry-date">${escapeHtml(exp.date)}</div>` : ""}
        </div>
        ${bulletsHtml ? `<ul class="bullets">${bulletsHtml}</ul>` : ""}
      </div>`;
    })
    .join("\n");

  const experienceSection = experienceItems
    ? `<section class="section">
        <h2 class="section-title">Work Experience</h2>
        ${experienceItems}
      </section>`
    : "";

  const projectItems = (data.projects || [])
    .filter((proj) => proj?.name)
    .map((proj) => {
      const title = proj.subtitle
        ? `<strong>${escapeHtml(proj.name)} &ndash; ${escapeHtml(proj.subtitle)}</strong>`
        : `<strong>${escapeHtml(proj.name)}</strong>`;

      const badge = proj.badge
        ? `<span class="sep"> | </span><em>${escapeHtml(proj.badge)}</em>`
        : "";

      const subParts = [];
      if (proj.techStack) {
        subParts.push(`<em>${escapeHtml(proj.techStack)}</em>`);
      }

      for (const link of proj.links || []) {
        if (!link?.url) continue;
        subParts.push(
          `<a class="inline-link" href="${escapeHtml(link.url)}">${escapeHtml(link.label || "GitHub")}</a>`
        );
      }

      const bulletsHtml = (proj.bullets || [])
        .filter(Boolean)
        .map((b) => `<li>${escapeHtml(b)}</li>`)
        .join("\n");

      return `<div class="block">
        <div class="entry-row">
          <div class="entry-left">${title}${badge}</div>
          ${proj.date ? `<div class="entry-date">${escapeHtml(proj.date)}</div>` : ""}
        </div>
        ${
          subParts.length > 0
            ? `<div class="project-sub">${subParts.join('<span class="sep"> | </span>')}</div>`
            : ""
        }
        ${bulletsHtml ? `<ul class="bullets">${bulletsHtml}</ul>` : ""}
      </div>`;
    })
    .join("\n");

  const projectsSection = projectItems
    ? `<section class="section">
        <h2 class="section-title">Projects</h2>
        ${projectItems}
      </section>`
    : "";

  const certItems = (data.certifications || [])
    .filter((c) => c?.name)
    .map((c) =>
      c.url
        ? `<a class="inline-link" href="${escapeHtml(c.url)}">${escapeHtml(c.name)}</a>`
        : escapeHtml(c.name)
    );

  const certificationsSection =
    certItems.length > 0
      ? `<section class="section">
          <h2 class="section-title">Certifications</h2>
          <p class="cert-line">${certItems.join(' <span class="dot">&bull;</span> ')}</p>
        </section>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(data.fullName || "Resume")}</title>
  <style>
    @page {
      size: A4;
      margin: 0.36in 0.46in;
    }

    :root {
      --font-size: 9.4pt;
      --line-height: 1.32;
      --section-gap: 7.5pt;
      --section-title-gap: 4.5pt;
      --block-gap: 4.5pt;
      --bullet-gap: 1.5pt;
      --header-gap: 6pt;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    html,
    body {
      background: #ffffff;
      color: #111111;
      font-family: 'Cambria', 'Liberation Serif', 'Georgia', 'Times New Roman', serif;
      font-size: var(--font-size);
      line-height: var(--line-height);
      -webkit-font-smoothing: antialiased;
    }

    .resume-root {
      width: 100%;
    }

    a {
      color: #111111;
      text-decoration: none;
    }

    a.inline-link {
      text-decoration: underline;
      text-decoration-color: #666666;
      text-underline-offset: 2px;
    }

    /* Header */
    .resume-header {
      text-align: center;
      margin-bottom: var(--header-gap);
    }

    .resume-name {
      font-size: 20pt;
      font-weight: 600;
      font-variant: small-caps;
      letter-spacing: 0.04em;
      line-height: 1.15;
      color: #0b0b0b;
      margin-bottom: 3.5pt;
    }

    .contact-line {
      font-size: 9pt;
      line-height: 1.35;
      color: #1a1a1a;
    }

    .sep {
      color: #555555;
    }

    /* Sections */
    .section {
      margin-top: var(--section-gap);
    }

    .section-title {
      font-size: calc(var(--font-size) + 1.8pt);
      font-weight: 700;
      color: #0b0b0b;
      border-bottom: 0.9pt solid #1a1a1a;
      padding-bottom: 1.5pt;
      margin-bottom: var(--section-title-gap);
      letter-spacing: 0.01em;
    }

    .summary-text {
      text-align: left;
      color: #1a1a1a;
    }

    /* Entries */
    .entry-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 10pt;
    }

    .education-row + .education-row {
      margin-top: 2pt;
    }

    .entry-left {
      flex: 1;
      min-width: 0;
    }

    .entry-date {
      flex-shrink: 0;
      white-space: nowrap;
      font-size: 9.3pt;
      color: #1a1a1a;
    }

    .muted {
      color: #333333;
      font-weight: 400;
    }

    /* Skills */
    .skill-row {
      margin-bottom: 1.5pt;
    }

    .skill-row:last-child {
      margin-bottom: 0;
    }

    /* Experience & Projects */
    .block {
      margin-bottom: var(--block-gap);
    }

    .block:last-child {
      margin-bottom: 0;
    }

    .project-sub {
      font-size: 9.2pt;
      color: #222222;
      margin-top: 0.5pt;
    }

    .bullets {
      list-style-type: disc;
      margin: 2.5pt 0 0 15pt;
      padding: 0;
    }

    .bullets li {
      margin-bottom: var(--bullet-gap);
      padding-left: 1.5pt;
    }

    .bullets li:last-child {
      margin-bottom: 0;
    }

    /* Certifications */
    .cert-line {
      color: #1a1a1a;
    }

    .dot {
      margin: 0 2pt;
    }
  </style>
</head>
<body>
  <div class="resume-root">
    <header class="resume-header">
      <h1 class="resume-name">${escapeHtml(data.fullName || "Resume")}</h1>
      ${renderContactRows(data.contact)}
    </header>

    ${summarySection}
    ${educationSection}
    ${skillsSection}
    ${experienceSection}
    ${projectsSection}
    ${certificationsSection}
  </div>
</body>
</html>`;
}

module.exports = {
  structuredResumeJsonSchema,
  ensureOriginalLinksPreserved,
  buildFallbackResumeData,
  renderAtsResumeHtml,
};
