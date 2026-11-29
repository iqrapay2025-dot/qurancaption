// EMAIL_FROM can be Resend's test sender (onboarding@resend.dev) which only delivers to the account owner's own email; a verified domain is required before real users can receive resets.
import "server-only";

export { sendMail } from "./mail-core";
