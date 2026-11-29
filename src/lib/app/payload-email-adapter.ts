import type { EmailAdapter, SendEmailOptions } from "payload";
import { sendMail } from "./mail-core";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeAddressString(raw: string): string | null {
  const angle = /<([^<>]+)>/.exec(raw);
  const candidate = (angle ? angle[1] : raw).trim();
  return candidate || null;
}

function extractAddresses(value: SendEmailOptions["to"]): string[] {
  if (!value) return [];
  if (typeof value === "string") {
    return value
      .split(",")
      .map((s) => normalizeAddressString(s))
      .filter((s): s is string => Boolean(s));
  }
  if (Array.isArray(value)) {
    return value.flatMap((entry) => extractAddresses(entry as SendEmailOptions["to"]));
  }
  if (typeof value === "object" && "address" in value && typeof value.address === "string") {
    const clean = normalizeAddressString(value.address);
    return clean ? [clean] : [];
  }
  return [];
}

function extractHtml(message: SendEmailOptions): string {
  if (typeof message.html === "string" && message.html.trim()) {
    return message.html;
  }
  if (Buffer.isBuffer(message.html)) {
    return message.html.toString("utf-8");
  }
  if (typeof message.text === "string" && message.text.trim()) {
    return `<pre style="font-family:sans-serif;white-space:pre-wrap;">${escapeHtml(message.text)}</pre>`;
  }
  return "<p></p>";
}

export function createPayloadEmailAdapter(): EmailAdapter {
  return () => ({
    name: "aayah-mail-adapter",
    defaultFromAddress: process.env.EMAIL_FROM || "noreply@aayahstudio.vercel.app",
    defaultFromName: "Aayah Studio",
    async sendEmail(message: SendEmailOptions) {
      const recipients = extractAddresses(message.to);
      if (recipients.length === 0) {
        throw new Error("No valid recipient address provided for admin email.");
      }

      const replyToList = extractAddresses(message.replyTo);
      const replyTo = replyToList[0];
      const subject = typeof message.subject === "string" && message.subject.trim()
        ? message.subject
        : "Aayah Studio Notification";
      const html = extractHtml(message);

      for (const to of recipients) {
        const ok = await sendMail(to, subject, html, replyTo ? { replyTo } : undefined);
        if (!ok) {
          throw new Error("Failed to send admin email via configured provider.");
        }
      }
    },
  });
}
