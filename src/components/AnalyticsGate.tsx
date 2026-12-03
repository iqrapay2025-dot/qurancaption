"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

const COOKIE_KEY = "cookie_consent_choice";
const CONSENT_CHANGE_EVENT = "cookie-consent:changed";
const RESET_EVENT = "cookie-consent:reset";

/**
 * Strictly gates Google Tag Manager (GTM-KPB88WMD), Vercel Analytics, and Speed Insights
 * behind explicit opt-in consent ("cookie_consent_choice === 'accepted'").
 * Before consent or after Decline, zero analytics scripts or beacons are loaded.
 */
export default function AnalyticsGate() {
  const [consented, setConsented] = useState(false);

  useEffect(() => {
    const syncConsent = () => {
      try {
        setConsented(localStorage.getItem(COOKIE_KEY) === "accepted");
      } catch {
        setConsented(false);
      }
    };

    syncConsent();
    window.addEventListener(CONSENT_CHANGE_EVENT, syncConsent);
    window.addEventListener(RESET_EVENT, syncConsent);
    window.addEventListener("storage", syncConsent);
    return () => {
      window.removeEventListener(CONSENT_CHANGE_EVENT, syncConsent);
      window.removeEventListener(RESET_EVENT, syncConsent);
      window.removeEventListener("storage", syncConsent);
    };
  }, []);

  if (!consented) return null;

  return (
    <>
      <Script
        id="gtm-src"
        strategy="afterInteractive"
        src="https://www.googletagmanager.com/gtm.js?id=GTM-KPB88WMD"
      />
      <Script id="gtm-init" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`}
      </Script>
      {process.env.VERCEL === "1" && (
        <>
          <Analytics />
          <SpeedInsights />
        </>
      )}
    </>
  );
}
