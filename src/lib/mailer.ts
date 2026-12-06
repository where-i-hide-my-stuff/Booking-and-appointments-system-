export interface Mail {
  to: string;
  subject: string;
  text: string;
}

/**
 * Email transport. Currently logs to the server console so the project runs with no
 * external accounts. To send real email, replace the body with a provider call
 * (Resend, Postmark, SES, SMTP via nodemailer) behind this same signature.
 */
export async function sendMail(mail: Mail): Promise<void> {
  if (process.env.NODE_ENV === "test") return;
  console.info(`[mail] to=${mail.to} subject="${mail.subject}"\n${mail.text}\n`);
}
