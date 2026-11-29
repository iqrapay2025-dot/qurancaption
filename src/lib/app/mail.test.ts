import { describe, it, expect, beforeEach, vi } from "vitest";
import { sendMail } from "@/lib/app/mail";
import { createPayloadEmailAdapter } from "@/lib/app/payload-email-adapter";

vi.mock("server-only", () => ({}));

describe("sendMail", () => {
  const html = `<p>Test email</p>`;

  beforeEach(() => {
    // Clear all email-related env vars before each test
    delete process.env.BREVO_API_KEY;
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
  });

  it("uses Brevo when BREVO_API_KEY and EMAIL_FROM are set", async () => {
    process.env.BREVO_API_KEY = "test-brevo-key";
    process.env.EMAIL_FROM = "test@example.com";

    // Mock fetch for Brevo API
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ status: "success" }), {
          status: 200,
        })
      )
    );

    await sendMail("user@example.com", "Test Subject", html);

    const fetchCall = (globalThis.fetch as ReturnType<typeof vi.spyOn>).mock
      .calls[0];
    expect(fetchCall[0]).toBe("https://api.brevo.com/v3/smtp/email");
    expect(fetchCall[1].headers).toEqual(
      expect.objectContaining({
        "api-key": "test-brevo-key",
        "Content-Type": "application/json",
      })
    );
    expect(fetchCall[1].body).toEqual(
      expect.stringContaining('"sender"')
    );
    expect(fetchCall[1].body).toEqual(
      expect.stringContaining('"htmlContent"')
    );

    fetchMock.mockRestore();
  });

  it("uses Resend when only RESEND_API_KEY and EMAIL_FROM are set", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.EMAIL_FROM = "test@example.com";

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ status: "success" }), {
          status: 200,
        })
      )
    );

    await sendMail("user@example.com", "Test Subject", html);

    const fetchCall = (globalThis.fetch as ReturnType<typeof vi.spyOn>).mock
      .calls[0];
    expect(fetchCall[0]).toBe("https://api.resend.com/emails");
    expect(fetchCall[1].headers).toEqual(
      expect.objectContaining({
        Authorization: "Bearer test-resend-key",
        "Content-Type": "application/json",
      })
    );
    expect(fetchCall[1].body).toEqual(
      expect.stringContaining('"from"')
    );
    expect(fetchCall[1].body).toEqual(
      expect.stringContaining('"to"')
    );

    fetchMock.mockRestore();
  });

  it("logs error and does not throw when neither provider is configured", async () => {
    // Neither BREVO_API_KEY nor RESEND_API_KEY nor EMAIL_FROM are set (cleared in beforeEach)

    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await sendMail("user@example.com", "Test Subject", html);

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[mail] email not configured: set BREVO_API_KEY and EMAIL_FROM, or RESEND_API_KEY and EMAIL_FROM"
    );

    consoleErrorSpy.mockRestore();
  });

  it("returns false (no throw) when neither provider is configured", async () => {
    // Should not throw, just log error

    await expect(sendMail("user@example.com", "Test Subject", html)).resolves.toBe(false);
  });
});

describe("createPayloadEmailAdapter", () => {
  beforeEach(() => {
    delete process.env.BREVO_API_KEY;
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
  });

  it("sends HTML and object-address emails via Brevo", async () => {
    process.env.BREVO_API_KEY = "test-brevo-key";
    process.env.EMAIL_FROM = "noreply@example.com";

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );

    const adapter = createPayloadEmailAdapter()({ payload: {} as any });
    expect(adapter.name).toBe("aayah-mail-adapter");
    expect(adapter.defaultFromAddress).toBe("noreply@example.com");

    await adapter.sendEmail({
      to: { address: "admin@example.com", name: "Admin" },
      subject: "Reset your password",
      html: "<p>Click link</p>",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.to).toEqual([{ email: "admin@example.com" }]);
    expect(body.subject).toBe("Reset your password");
    expect(body.htmlContent).toBe("<p>Click link</p>");

    fetchMock.mockRestore();
  });

  it("escapes plain text fallback when html is omitted", async () => {
    process.env.RESEND_API_KEY = "test-resend-key";
    process.env.EMAIL_FROM = "noreply@example.com";

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ id: "1" }), { status: 200 })
    );

    const adapter = createPayloadEmailAdapter()({ payload: {} as any });
    await adapter.sendEmail({
      to: "Admin User <admin@example.com>",
      subject: "Reset",
      text: "Hello <Admin> & welcome",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.to).toEqual(["admin@example.com"]);
    expect(body.html).toContain("Hello &lt;Admin&gt; &amp; welcome");

    fetchMock.mockRestore();
  });

  it("throws when delivery fails or no provider is configured", async () => {
    const adapter = createPayloadEmailAdapter()({ payload: {} as any });
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      adapter.sendEmail({
        to: "admin@example.com",
        subject: "Reset",
        html: "<p>Test</p>",
      })
    ).rejects.toThrow(/Failed to send admin email/);

    consoleSpy.mockRestore();
  });
});