const nodemailer = require("nodemailer");

// Email delivery for password recovery codes. Configure SMTP_* in .env
// (any provider: Gmail app password, Brevo, Mailgun SMTP, Resend SMTP...).
const isMailConfigured = () => Boolean(process.env.SMTP_HOST);

let transporter;
const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE || "false") === "true",
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
  }
  return transporter;
};

const sendMail = async ({ to, subject, text }) => {
  await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER || "no-reply@nuqtatdam.local",
    to,
    subject,
    text,
  });
};

module.exports = { isMailConfigured, sendMail };
