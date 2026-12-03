import nodemailer from 'nodemailer';

// SMTP settings come from the environment, e.g. Gmail with an App Password:
// SMTP_HOST=smtp.gmail.com SMTP_PORT=465 SMTP_USER=you@gmail.com SMTP_PASS=<app password>
const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;

export const mailConfigured = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS);

const transport = mailConfigured
  ? nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 465,
    secure: (Number(SMTP_PORT) || 465) === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  })
  : null;

export async function sendMail({ to, subject, text, html }) {
  if (!transport) throw new Error('mail not configured');
  await transport.sendMail({ from: MAIL_FROM || `العبرية بين يديك <${SMTP_USER}>`, to, subject, text, html });
}
