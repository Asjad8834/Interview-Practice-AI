const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    type: "OAuth2",
    user: process.env.GOOGLE_USER,
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    refreshToken: process.env.GOOGLE_REFRESH_TOKEN,
  },
});

transporter.verify((error) => {
  if (error) {
    console.error("Email transporter configuration error:", error.message);
  } else {
    console.log("Email service is ready to send messages");
  }
});

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const sendEmail = async ({ to, subject, text, html }) => {
  const info = await transporter.sendMail({
    from: `"AI Interview Prep" <${process.env.GOOGLE_USER}>`,
    to,
    subject,
    text,
    html,
  });

  return info;
};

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
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px 0;">
                <tr>
                  <td align="center" style="background-color:#1c2230;border:1px solid #3b2a4a;border-radius:14px;padding:24px 16px;">
                    <p style="margin:0 0 10px 0;font-size:11px;font-weight:600;letter-spacing:1.6px;text-transform:uppercase;color:#7d8590;">
                      Your 6-Digit Verification Code
                    </p>
                    <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:36px;font-weight:800;letter-spacing:10px;color:#ffffff;padding-left:10px;line-height:1.2;">
                      ${safeOtp}
                    </div>
                    <div style="margin-top:14px;display:inline-block;padding:5px 12px;border-radius:999px;background-color:rgba(255,45,120,0.12);border:1px solid rgba(255,45,120,0.3);font-size:12px;font-weight:600;color:#ff6b9d;">
                      Expires in ${expiresInMinutes} minutes
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Feature Highlights -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#121720;border:1px solid #232b3d;border-radius:12px;margin:0 0 24px 0;">
                <tr>
                  <td style="padding:18px 20px;">
                    <p style="margin:0 0 10px 0;font-size:13px;font-weight:600;color:#e6edf3;">
                      Once verified, you&rsquo;ll unlock:
                    </p>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="padding:4px 0;font-size:13px;line-height:1.5;color:#9da7b3;">
                          <span style="color:#ff2d78;font-weight:700;margin-right:8px;">&#10003;</span>
                          Tailored technical &amp; behavioral interview questions
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;font-size:13px;line-height:1.5;color:#9da7b3;">
                          <span style="color:#a855f7;font-weight:700;margin-right:8px;">&#10003;</span>
                          Role match scoring, skill gap analysis &amp; day-by-day prep roadmap
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:4px 0;font-size:13px;line-height:1.5;color:#9da7b3;">
                          <span style="color:#3fb950;font-weight:700;margin-right:8px;">&#10003;</span>
                          Instant AI-tailored resume PDF downloads
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Security Notice -->
              <p style="margin:0;font-size:12px;line-height:1.6;color:#7d8590;text-align:center;">
                For your security, never share this code with anyone. If you didn&rsquo;t create an AI Interview Prep account, you can safely ignore this email.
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
  const subject = `${otp} is your AI Interview Prep verification code`;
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

module.exports = {
  sendEmail,
  sendVerificationOtpEmail,
  sendWelcomeEmail,
};
