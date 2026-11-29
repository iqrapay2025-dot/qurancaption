import { describe, it, expect } from "vitest";
import { Users } from "./Users";

describe("Users access", () => {
  const fields = Users.fields as any[];
  const get = (name: string) => fields.find((f) => f.name === name);
  const admin = { req: { user: { collection: "admins" } } };
  const customer = { req: { user: { collection: "users" } } };
  const anon = { req: {} };

  const neverWritable = (n: string) => {
    for (const who of [admin, customer, anon]) {
      expect(get(n).access.create(who)).toBe(false);
      expect(get(n).access.update(who)).toBe(false);
    }
  };

  // Secrets: nobody can read them through Payload, admins included.
  for (const n of ["googleId", "customerRef", "subscriptionRef", "emailToken", "presets"]) {
    it(`${n} is unreadable and unwritable for everyone, admins included`, () => {
      neverWritable(n);
      for (const who of [admin, customer, anon]) expect(get(n).access.read(who)).toBe(false);
    });
  }

  it("hasPassword is never writable and only readable by authenticated users", () => {
    neverWritable("hasPassword");
    expect(get("hasPassword").access.read(admin)).toBe(true);
    expect(get("hasPassword").access.read(customer)).toBe(true);
    expect(get("hasPassword").access.read(anon)).toBe(false);
  });

  // Billing & system metadata: admins may read it, nobody may write it.
  for (const n of ["provider", "billingStatus", "proUntil", "cancelAtPeriodEnd", "lastFridayReminderSentAt", "lastBlogNewsletterSentAt"]) {
    it(`${n} is readable by admins only and writable by nobody`, () => {
      neverWritable(n);
      expect(get(n).access.read(admin)).toBe(true);
      expect(get(n).access.read(customer)).toBe(false);
      expect(get(n).access.read(anon)).toBe(false);
    });
  }

  it("provider options include paystack and flutterwave", () => {
    const f = get("provider");
    expect(f.options).toContain("paystack");
    expect(f.options).toContain("flutterwave");
  });
});