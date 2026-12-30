const nodemailer = require("nodemailer");
const MailComposer = require("nodemailer/lib/mail-composer");

const RESEND_API_URL = "https://api.resend.com/emails";
const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GMAIL_SEND_URL =
  "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

const hasGmailOAuthConfig = () =>
  Boolean(
    process.env.GOOGLE_USER &&
      process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REFRESH_TOKEN
  );

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

function buildRawMimeMessage({ from, to, replyTo, subject, text, html }) {
  return new Promise((resolve, reject) => {
    const mail = new MailComposer({
      from,
      to,
      replyTo,
      subject,
      text,
      html,
      date: new Date(),
    });
    mail.compile().build((err, message) => {
      if (err) return reject(err);
      return resolve(message.toString("base64url"));
    });
  });
}

async function fetchGmailAccessToken() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } =
    process.env;

  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REFRESH_TOKEN) {
    throw new Error(
      "Missing Google OAuth2 credentials (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN)."
    );
  }

  const body = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    refresh_token: GOOGLE_REFRESH_TOKEN,
    grant_type: "refresh_token",
  });

  const response = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15000),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || !data.access_token) {
    const reason =
      data.error_description || data.error || `HTTP ${response.status}`;
    throw new Error(`Failed to obtain Gmail OAuth2 access token: ${reason}`);
  }

  return data.access_token;
}

async function sendViaGmailRestApi({ from, to, replyTo, subject, text, html }) {
  const accessToken = await fetchGmailAccessToken();
  const raw = await buildRawMimeMessage({
    from,
    to,
    replyTo,
    subject,
    text,
    html,
  });

  const response = await fetch(GMAIL_SEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(20000),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const reason =
      data?.error?.message || data?.error || `HTTP ${response.status}`;
    throw new Error(`Gmail REST API send failed: ${reason}`);
  }

  return data;
}

async function sendViaSmtpFallback({ from, to, replyTo, subject, text, html }) {
  const accessToken = await fetchGmailAccessToken();

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    family: 4, // Force IPv4 (avoids ENETUNREACH on IPv6-less containers)
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      type: "OAuth2",
      user: process.env.GOOGLE_USER,
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      refreshToken: process.env.GOOGLE_REFRESH_TOKEN,
      accessToken,
    },
  });

  return transporter.sendMail({ from, to, replyTo, subject, text, html });
}

async function sendViaResend({ to, subject, text, html }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("RESEND_API_KEY is not configured.");
  }

  const from =
    process.env.EMAIL_FROM ||
    "AI Interview Prep <noreply@verification.asjadiftakhar.com>";
  const replyTo = process.env.EMAIL_REPLY_TO?.trim();

  const payload = {
    from,
    to: Array.isArray(to) ? to : [to],
    subject,
    text,
    html,
  };

  if (replyTo) {
    payload.reply_to = replyTo;
  }

  const response = await fetch(RESEND_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const reason = data?.message || data?.name || `HTTP ${response.status}`;
    throw new Error(`Resend API send failed: ${reason}`);
  }

  return data;
}

const sendEmail = async ({ to, subject, text, html }) => {
  // 1. Primary: Resend HTTPS API (custom domain SPF/DKIM/DMARC -> Primary Inbox)
  if (process.env.RESEND_API_KEY) {
    try {
      return await sendViaResend({ to, subject, text, html });
    } catch (resendError) {
      console.error("Resend API failed:", resendError.message);

      if (!hasGmailOAuthConfig()) {
        throw resendError;
      }

      console.warn("Falling back to Gmail OAuth2 HTTPS API...");
    }
  }

  // 2. Fallback: Gmail REST API over HTTPS (port 443) -> IPv4 SMTP
  if (!process.env.GOOGLE_USER) {
    throw new Error(
      "No email provider configured (set RESEND_API_KEY or Gmail OAuth2 env vars)."
    );
  }

  const mailPayload = {
    from: `"AI Interview Prep" <${process.env.GOOGLE_USER}>`,
    replyTo: process.env.GOOGLE_USER,
    to,
    subject,
    text,
    html,
  };

  try {
    return await sendViaGmailRestApi(mailPayload);
  } catch (apiError) {
    console.warn(
      "Gmail REST API failed, trying IPv4 SMTP fallback:",
      apiError.message
    );

    try {
      return await sendViaSmtpFallback(mailPayload);
    } catch (smtpError) {
      console.error("SMTP fallback also failed:", smtpError.message);
      throw apiError;
    }
  }
};

// Lightweight startup check
if (process.env.RESEND_API_KEY) {
  console.log("Email service (Resend HTTPS) is ready");
} else if (hasGmailOAuthConfig()) {
  fetchGmailAccessToken()
    .then(() => console.log("Email service (Gmail OAuth2 HTTPS) is ready"))
    .catch((err) =>
      console.error("Email service OAuth2 configuration error:", err.message)
    );
}

const buildVerificationOtpHtml = ({ username, otp, expiresInMinutes }) => {
  const safeName = escapeHtml(username || "there");
  const safeOtp = escapeHtml(otp);
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verify your email — AI Interview Prep</title>
</head>
<body style="margin:0;padding:0;background-color:#0d1117;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e6edf3;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0d1117;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#161b22;border:1px solid #2a3348;border-radius:16px;overflow:hidden;">

          <!-- Top Gradient Bar -->
          <tr>
            <td style="height:5px;background:linear-gradient(90deg,#ff2d78 0%,#a855f7 55%,#6366f1 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Brand Header -->
          <tr>
            <td style="padding:32px 32px 18px 32px;text-align:center;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
                <tr>
                  <td style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#ff2d78,#a855f7);text-align:center;vertical-align:middle;font-size:18px;font-weight:800;color:#ffffff;letter-spacing:-0.5px;">
                    AI
                  </td>
                  <td style="padding-left:12px;font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.4px;">
                    AI Interview Prep
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding:8px 32px 28px 32px;">
              <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#ff2d78;text-align:center;">
                Email Verification
              </p>

              <h1 style="margin:0 0 14px 0;font-size:24px;line-height:1.3;font-weight:700;color:#ffffff;text-align:center;">
                Confirm your email address
              </h1>

              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.65;color:#9da7b3;text-align:center;">
                Hi <strong style="color:#e6edf3;">${safeName}</strong>, thanks for signing up for AI Interview Prep! Use the one-time verification code below to activate your account and start building personalized interview strategies.
              </p>

              <!-- OTP Box -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px 0;">
                <tr>
                  <td align="center" style="background-color:#1c2230;border:1px solid #3b2a4a;border-radius:14px;padding:24px 16px;">
                    <p style="margin:0 0 10px 0;font-size:11px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:#7d8590;">
                      Your 6-Digit Verification Code
                    </p>
                    <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:36px;font-weight:800;letter-spacing:10px;color:#ffffff;padding-left:10px;line-height:1.2;">
                      ${safeOtp}
                    </div>
                    <p style="margin:14px 0 0 0;font-size:12px;font-weight:600;color:#ff6b9d;">
                      Expires in ${expiresInMinutes} minutes
                    </p>
                  </td>
                </tr>
              </table>

              <!-- Security Notice -->
              <p style="margin:0;font-size:12px;line-height:1.6;color:#7d8590;text-align:center;">
                Never share this code with anyone. If you did not request this code, you can safely ignore this email.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:18px 32px;background-color:#11161f;border-top:1px solid #232b3d;text-align:center;">
              <p style="margin:0;font-size:12px;color:#6e7681;">
                &copy; ${year} AI Interview Prep &bull; Personalized AI Interview Coaching
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

const buildWelcomeHtml = ({ username }) => {
  const safeName = escapeHtml(username || "there");
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to AI Interview Prep</title>
</head>
<body style="margin:0;padding:0;background-color:#0d1117;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e6edf3;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0d1117;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#161b22;border:1px solid #2a3348;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="height:5px;background:linear-gradient(90deg,#ff2d78 0%,#a855f7 55%,#3fb950 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:32px;text-align:center;">
              <div style="display:inline-block;padding:6px 14px;border-radius:999px;background-color:rgba(63,185,80,0.12);border:1px solid rgba(63,185,80,0.3);font-size:12px;font-weight:700;color:#3fb950;margin-bottom:16px;">
                &#10003; Email Verified
              </div>
              <h1 style="margin:0 0 12px 0;font-size:24px;font-weight:700;color:#ffffff;">
                Welcome aboard, ${safeName}!
              </h1>
              <p style="margin:0 0 20px 0;font-size:15px;line-height:1.65;color:#9da7b3;">
                Your email address is verified and your <strong style="color:#e6edf3;">AI Interview Prep</strong> workspace is ready. Paste any target job description and upload your resume PDF to generate your custom interview strategy.
              </p>
              <p style="margin:0;font-size:13px;color:#7d8590;">
                Wishing you the very best in your upcoming interviews!
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background-color:#11161f;border-top:1px solid #232b3d;text-align:center;">
              <p style="margin:0;font-size:12px;color:#6e7681;">
                &copy; ${year} AI Interview Prep
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

async function sendVerificationOtpEmail({
  email,
  username,
  otp,
  expiresInMinutes = 10,
}) {
  const subject = "Your AI Interview Prep verification code";
  const text = [
    `Hi ${username || "there"},`,
    "",
    `Your AI Interview Prep verification code is: ${otp}`,
    `This code expires in ${expiresInMinutes} minutes.`,
    "",
    "Enter this code on the verification page to activate your account.",
    "If you didn't request this code, you can safely ignore this email.",
  ].join("\n");

  const html = buildVerificationOtpHtml({ username, otp, expiresInMinutes });

  return sendEmail({ to: email, subject, text, html });
}

async function sendPasswordResetOtpEmail({
  email,
  username,
  otp,
  expiresInMinutes = 10,
}) {
  const safeName = escapeHtml(username || "there");
  const safeOtp = escapeHtml(otp);
  const year = new Date().getFullYear();

  const subject = "Reset your AI Interview Prep password";
  const text = [
    `Hi ${username || "there"},`,
    "",
    `Your AI Interview Prep password reset code is: ${otp}`,
    `This code expires in ${expiresInMinutes} minutes.`,
    "",
    "Enter this code on the password reset page to choose a new password.",
    "If you did not request a password reset, you can safely ignore this email — your password has not been changed.",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset your password — AI Interview Prep</title>
</head>
<body style="margin:0;padding:0;background-color:#0d1117;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e6edf3;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0d1117;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#161b22;border:1px solid #2a3348;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="height:5px;background:linear-gradient(90deg,#ff2d78 0%,#a855f7 55%,#6366f1 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:32px 32px 18px 32px;text-align:center;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
                <tr>
                  <td style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#ff2d78,#a855f7);text-align:center;vertical-align:middle;font-size:18px;font-weight:800;color:#ffffff;letter-spacing:-0.5px;">
                    AI
                  </td>
                  <td style="padding-left:12px;font-size:20px;font-weight:700;color:#ffffff;letter-spacing:-0.4px;">
                    AI Interview Prep
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 32px 28px 32px;">
              <p style="margin:0 0 8px 0;font-size:12px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#a855f7;text-align:center;">
                Password Reset
              </p>
              <h1 style="margin:0 0 14px 0;font-size:24px;line-height:1.3;font-weight:700;color:#ffffff;text-align:center;">
                Reset your password
              </h1>
              <p style="margin:0 0 24px 0;font-size:15px;line-height:1.65;color:#9da7b3;text-align:center;">
                Hi <strong style="color:#e6edf3;">${safeName}</strong>, we received a request to reset the password for your AI Interview Prep account. Use the 6-digit code below to set a new password.
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px 0;">
                <tr>
                  <td align="center" style="background-color:#1c2230;border:1px solid #3b2a4a;border-radius:14px;padding:24px 16px;">
                    <p style="margin:0 0 10px 0;font-size:11px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:#7d8590;">
                      Your 6-Digit Reset Code
                    </p>
                    <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:36px;font-weight:800;letter-spacing:10px;color:#ffffff;padding-left:10px;line-height:1.2;">
                      ${safeOtp}
                    </div>
                    <p style="margin:14px 0 0 0;font-size:12px;font-weight:600;color:#ff6b9d;">
                      Expires in ${expiresInMinutes} minutes
                    </p>
                  </td>
                </tr>
              </table>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#7d8590;text-align:center;">
                Never share this code with anyone. If you did not request a password reset, you can safely ignore this email &mdash; your account remains secure.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#11161f;border-top:1px solid #232b3d;text-align:center;">
              <p style="margin:0;font-size:12px;color:#6e7681;">
                &copy; ${year} AI Interview Prep &bull; Personalized AI Interview Coaching
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendEmail({ to: email, subject, text, html });
}

async function sendWelcomeEmail({ email, username }) {
  const subject = "Welcome to AI Interview Prep — Your account is verified!";
  const text = [
    `Hi ${username || "there"},`,
    "",
    "Your email has been verified and your AI Interview Prep account is now active.",
    "Upload your resume and paste a target job description to build your personalized interview plan.",
    "",
    "Best of luck with your interviews!",
  ].join("\n");

  const html = buildWelcomeHtml({ username });

  return sendEmail({ to: email, subject, text, html });
}

const NOTIFICATION_TYPE_META = {
  info: { label: "Update", color: "#60a5fa" },
  success: { label: "Good News", color: "#3fb950" },
  warning: { label: "Important Notice", color: "#f5a623" },
  announcement: { label: "Announcement", color: "#ff6b9d" },
};

async function sendAdminNotificationEmail({
  email,
  username,
  title,
  message,
  type = "info",
}) {
  const safeName = escapeHtml(username || "there");
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message).replace(/\r?\n/g, "<br />");
  const meta = NOTIFICATION_TYPE_META[type] || NOTIFICATION_TYPE_META.info;
  const year = new Date().getFullYear();

  const subject = `${title} — AI Interview Prep`;
  const text = [
    `Hi ${username || "there"},`,
    "",
    title,
    "",
    message,
    "",
    "— AI Interview Prep Team",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#0d1117;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e6edf3;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0d1117;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#161b22;border:1px solid #2a3348;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="height:5px;background:linear-gradient(90deg,#ff2d78 0%,#a855f7 55%,#6366f1 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:28px 32px;">
              <p style="margin:0 0 10px 0;font-size:11px;font-weight:700;letter-spacing:1.6px;text-transform:uppercase;color:${meta.color};">
                ${escapeHtml(meta.label)}
              </p>
              <h1 style="margin:0 0 14px 0;font-size:21px;line-height:1.35;font-weight:700;color:#ffffff;">
                ${safeTitle}
              </h1>
              <p style="margin:0 0 14px 0;font-size:14px;color:#9da7b3;">
                Hi <strong style="color:#e6edf3;">${safeName}</strong>,
              </p>
              <div style="padding:16px 18px;background-color:#1c2230;border:1px solid #2a3348;border-radius:12px;font-size:14px;line-height:1.65;color:#e6edf3;">
                ${safeMessage}
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background-color:#11161f;border-top:1px solid #232b3d;text-align:center;">
              <p style="margin:0;font-size:12px;color:#6e7681;">
                &copy; ${year} AI Interview Prep
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendEmail({ to: email, subject, text, html });
}

module.exports = {
  sendEmail,
  sendVerificationOtpEmail,
  sendPasswordResetOtpEmail,
  sendWelcomeEmail,
  sendAdminNotificationEmail,
};
