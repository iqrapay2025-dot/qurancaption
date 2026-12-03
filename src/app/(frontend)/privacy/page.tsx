import type { Metadata } from "next"
import { LegalPage } from "@/components/LegalPage"
import { SITE } from "@/lib/site"

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How Aayah Studio handles personal data, voice audio, prayer times, cookies, and your privacy rights.",
  alternates: { canonical: "/privacy" },
}

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <section>
        <h2>Data controller & contact</h2>
        <p>
          <strong>{SITE.name}</strong> operates this platform and acts as the data controller for personal data
          processed through your account, projects, and subscriptions. For privacy requests, data access, or deletions,
          email <a href={`mailto:${SITE.email}`}>{SITE.email}</a> or visit our <a href="/contact">Contact page</a>.
        </p>
      </section>

      <section>
        <h2>What we collect & lawful bases</h2>
        <ul>
          <li>
            <strong>Account data (Contract / Consent):</strong> Email address, display name, profile avatar URL, email
            verification timestamps, and a salted password hash (if not using Google sign-in).
          </li>
          <li>
            <strong>Project & usage data (Contract / Legitimate Interest):</strong> Saved Caption Studio projects (surah,
            verse ranges, styles, presets), monthly usage counters, and anonymous blog engagement identifiers (a random
            browser client ID for post likes).
          </li>
          <li>
            <strong>Billing & transaction data (Contract / Legal Obligation):</strong> Plan tier, customer/subscription
            references, and verified payment event records from Paystack or Flutterwave. We never collect or store payment
            card numbers.
          </li>
          <li>
            <strong>Voice recitation & auto-timing audio (Explicit Action / Contract):</strong> When you record audio
            for memorization checking or upload audio for auto-timing, that audio clip is transmitted solely to perform
            speech-to-text alignment and is not retained permanently by Aayah Studio after processing completes.
          </li>
          <li>
            <strong>Location for Prayer & Suhoor/Iftar times (Permission-Based):</strong> Coordinates (if you grant
            browser geolocation) or your chosen city name are sent directly to calculate local prayer, Suhoor, and Iftar
            schedules.
          </li>
          <li>
            <strong>Network & security logs (Legitimate Interest):</strong> Request IP addresses processed ephemerally in
            rate-limit stores to protect accounts and AI/export endpoints from abuse.
          </li>
        </ul>
      </section>

      <section>
        <h2>Cookies & optional analytics</h2>
        <ul>
          <li>
            <strong>app-session</strong> (HTTP-only, essential): Keeps you signed in across pages and is cleared on logout.
          </li>
          <li>
            <strong>qcs_guest_export</strong> (HTTP-only, essential): Enforces the single free unauthenticated caption
            trial export.
          </li>
          <li>
            <strong>Local storage preferences</strong> (browser-only): Stores theme, Quran/Tafsir settings, Hifz planner,
            Adhkar counters, and offline downloads locally in your browser.
          </li>
        </ul>
        <p>
          <strong>Optional analytics cookies:</strong> Google Tag Manager / Google Analytics 4 and Vercel Analytics remain
          disabled by default and load <strong>only</strong> if you click <strong>Accept</strong> on the cookie banner.
          Clicking <strong>Decline</strong> prevents analytics scripts from loading, and you can change your choice at
          any time using <strong>Cookie settings</strong> in the footer.
        </p>
      </section>

      <section>
        <h2>Third-party processors & sub-processors</h2>
        <ul>
          <li><strong>Vercel:</strong> Application hosting, edge delivery, and (when consented) analytics telemetry.</li>
          <li><strong>Paystack & Flutterwave:</strong> Payment processing and subscription lifecycle webhooks under their own privacy policies.</li>
          <li><strong>OpenAI & Hugging Face:</strong> Process uploaded or recorded recitation audio solely to generate speech-to-text timestamps/transcripts when requested.</li>
          <li><strong>Google LLC:</strong> Google OAuth (when you choose &ldquo;Sign in with Google&rdquo;) and Google Analytics/GTM (only after clicking Accept).</li>
          <li><strong>AlAdhan API:</strong> Receives latitude/longitude or selected city parameters to return daily prayer, Suhoor, and Iftar timetables.</li>
          <li><strong>Upstash Redis:</strong> Stores short-lived rate-limit counters (IP/account rate keys).</li>
          <li><strong>Brevo / Resend:</strong> Delivers account verification, password reset, billing notices, and opted-in reminders/newsletters. Every reminder or newsletter email includes a signed one-click unsubscribe link.</li>
          <li><strong><a href={SITE.api.url} target="_blank" rel="noreferrer">UmmahAPI</a>:</strong> Fetches public Quran text, translations, and audio metadata on the server without sharing your personal data.</li>
        </ul>
      </section>

      <section>
        <h2>Retention & your rights (GDPR & Nigeria NDPA 2023)</h2>
        <p>
          Account profiles and saved projects are retained while your account remains active. Verification and password
          reset tokens expire automatically. Security rate-limit counters expire automatically within minutes to hours.
          Verified billing ledger records are retained as required for financial, tax, and chargeback compliance.
        </p>
        <p>
          Under the <strong>Nigeria Data Protection Act (NDPA 2023)</strong>, <strong>GDPR</strong>, and similar privacy
          laws, you have the right to access, export, rectify, erase, or restrict processing of your personal data, and to
          withdraw consent at any time without affecting prior lawful processing:
        </p>
        <ul>
          <li>Export all stored account, project, subscription, and usage records directly in <strong>Account Settings</strong>.</li>
          <li>Delete your account permanently in <strong>Account Settings</strong>, which erases your profile, projects, usage records, and newsletter subscriptions immediately.</li>
          <li>Withdraw email consent via any signed unsubscribe link or Account Settings, and withdraw cookie consent via Cookie settings.</li>
        </ul>
      </section>

      <section>
        <h2>Security</h2>
        <p>
          All traffic uses HTTPS, sessions use HTTP-only SameSite cookies, passwords are salted and hashed, and payment
          webhooks and unsubscribe links are cryptographically signature-verified. Report any security concern immediately
          to <a href={`mailto:${SITE.email}`}>{SITE.email}</a>.
        </p>
      </section>
    </LegalPage>
  )
}
