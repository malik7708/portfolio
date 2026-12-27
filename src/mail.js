// Email is optional: it works once the SMTP_ lines in .env are filled in.
import nodemailer from 'nodemailer';
import { config } from './config.js';

export const mailReady = Boolean(config.smtp.host);
const transport = mailReady && nodemailer.createTransport({
  host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465,
  ...(config.smtp.user && { auth: { user: config.smtp.user, pass: config.smtp.password } }),
});

/** Never stops a visitor's request: a failed email is only written to the log. */
export async function sendMail({ to, subject, text, replyTo }) {
  if (!mailReady || !to) return false;
  try {
    await transport.sendMail({ from: config.smtp.from || config.smtp.user, to, subject: subject.replace(/[\r\n]+/g, ' '), text, ...(replyTo && { replyTo }) });
    return true;
  } catch (err) {
    console.error(`Email to ${to} failed: ${err.message}`);
    return false;
  }
}
