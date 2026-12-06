export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export interface ResendConfig {
  apiKey: string;
  /** e.g. `Cedar Family Clinic <bookings@yourdomain.com>`. The domain must be verified in Resend. */
  from: string;
}

/** Sends one email through Resend's HTTP API. Throws if the provider rejects it. */
export async function sendViaResend(mail: Mail, config: ResendConfig, fetchFn: typeof fetch = fetch): Promise<void> {
  const res = await fetchFn("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: config.from, to: [mail.to], subject: mail.subject, text: mail.text }),
  });
  if (!res.ok) {
    // The body explains why (unverified domain, bad key). It never contains our key.
    const detail = await res.text().catch(() => "");
    throw new Error(`Email provider responded ${res.status}: ${detail.slice(0, 200)}`);
  }
}

/**
 * Email entry point used by the app.
 *
 * - With `RESEND_API_KEY` and `EMAIL_FROM` set, messages are sent through Resend.
 * - Otherwise they are written to the server log, so the project runs with no accounts.
 *
 * Callers treat failure as non-fatal: a booking must never be undone by an email problem.
 */
export async function sendMail(mail: Mail): Promise<void> {
  if (process.env.NODE_ENV === "test") return;

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (apiKey && from) {
    await sendViaResend(mail, { apiKey, from });
    return;
  }
  console.info(`[mail] (not sent: no email provider configured) to=${mail.to} subject="${mail.subject}"\n${mail.text}\n`);
}
