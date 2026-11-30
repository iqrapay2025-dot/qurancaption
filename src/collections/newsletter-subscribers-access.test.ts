import { describe, it, expect } from "vitest";
import { NewsletterSubscribers } from "./NewsletterSubscribers";

describe("NewsletterSubscribers access", () => {
  const fields = NewsletterSubscribers.fields as any[];
  const get = (name: string) => fields.find((f) => f.name === name);
  const admin = { req: { user: { collection: "admins" } } };
  const customer = { req: { user: { collection: "users" } } };
  const anon = { req: {} };

  it("restricts collection CRUD strictly to admins", () => {
    const access = NewsletterSubscribers.access as any;
    for (const op of ["read", "create", "update", "delete"]) {
      expect(access[op](admin)).toBe(true);
      expect(access[op](customer)).toBe(false);
      expect(access[op](anon)).toBe(false);
    }
  });

  it("hides and locks confirmation token hashes for everyone", () => {
    for (const fieldName of ["confirmTokenHash", "confirmTokenExpires"]) {
      const f = get(fieldName);
      for (const who of [admin, customer, anon]) {
        expect(f.access.read(who)).toBe(false);
        expect(f.access.create(who)).toBe(false);
        expect(f.access.update(who)).toBe(false);
      }
    }
  });

  it("makes audit timestamps admin-read-only", () => {
    for (const fieldName of [
      "confirmedAt",
      "unsubscribedAt",
      "lastNewsletterSentAt",
      "lastFridayReminderSentAt",
    ]) {
      const f = get(fieldName);
      expect(f.access.read(admin)).toBe(true);
      expect(f.access.read(customer)).toBe(false);
      expect(f.access.read(anon)).toBe(false);
      for (const who of [admin, customer, anon]) {
        expect(f.access.create(who)).toBe(false);
        expect(f.access.update(who)).toBe(false);
      }
    }
  });
});
