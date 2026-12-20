import React from "react"
import type { Metadata, Viewport } from "next"
import Script from "next/script"
import { BodyCustomCode, renderHeadCustomCode } from "@/lib/make-custom-code"
import {
  makeSiteSettings,
  sanitizeHtmlAttribute,
} from "@/lib/make-site-settings"
import { siteUrl } from "@/lib/site"
import { BRAND_NAME, BRAND_DESCRIPTION, SEO_TITLE } from "@/lib/brand"
import "./styles.css"
import AnalyticsGate from "@/components/AnalyticsGate"
import CookieConsent from "@/components/CookieConsent"
import CookieSettingsBar from "@/components/CookieSettingsBar"
import SplashLoader from "@/components/SplashLoader"
import BackToTop from "@/components/BackToTop"
import { PlannerReminderToast } from "@/components/planner/PlannerReminderToast"
import { AdhanAlarmController } from "@/components/prayer-times/AdhanAlarmController"

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
}

const title = SEO_TITLE
const description = BRAND_DESCRIPTION
const socialImage = makeSiteSettings.openGraph?.image

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: title, template: `%s | ${BRAND_NAME}` },
  description,
  applicationName: BRAND_NAME,
  keywords: [
    "Quran captions",
    "Quran subtitles",
    "SRT",
    "VTT",
    "Quran video",
    "CapCut",
    "Premiere Pro",
    "Quran translation",
    "tilawah",
  ],
  robots:
    process.env.ALLOW_INDEXING === "true"
      ? undefined
      : { index: false, follow: false },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon.ico" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: BRAND_NAME,
  },
  openGraph: {
    type: "website",
    siteName: BRAND_NAME,
    title,
    description,
    images: socialImage ? [socialImage] : undefined,
  },
  twitter: {
    card: "summary_large_image",
    site: "@aayahstudio",
    creator: "@aayahstudio",
    title,
    description,
    images: socialImage ? [socialImage] : undefined,
  },
}

import { GlobalAudioProvider } from "@/components/audio/GlobalAudioProvider";
import { MiniPlayer } from "@/components/audio/MiniPlayer";
import { AdhkarAudioProvider } from "@/lib/adhkar/audio-context";
import { AdhkarMiniPlayer } from "@/components/adhkar/AdhkarMiniPlayer";
import { TourProvider } from "@/components/tour/TourProvider";
import { OfflineBanner } from "@/components/offline/OfflineBanner";
import { SessionProvider } from "@/components/auth/SessionProvider";
import { GlobalAuthGate } from "@/components/auth/GlobalAuthGate";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const language = sanitizeHtmlAttribute(makeSiteSettings.language) || "en"
  const addBypassLinks = makeSiteSettings.accessibility?.addBypassLinks === true
  const customScripts = makeSiteSettings.customScripts

  return (
    <html lang={language} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {renderHeadCustomCode(customScripts?.headStart, "head-start")}
        {renderHeadCustomCode(customScripts?.headEnd, "head-end")}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="Aayah Studio" />
        <meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff" />
        <meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0c1329" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link
          rel="preload"
          href="/fonts/Figtree-Regular.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/AmiriQuran-Regular.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/Amiri-Regular.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link rel="manifest" href="/site.webmanifest" />
      </head>
      <body className="min-h-screen antialiased">
        <Script id="qcs-theme-init" strategy="beforeInteractive">
          {`(function(){try{var d=document.documentElement;var t=localStorage.getItem("qcs-theme");var isDark=t==="dark"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);if(isDark){d.classList.add("dark");}else{d.classList.remove("dark");}if(sessionStorage.getItem("qcs-splash"))d.dataset.splash="seen";var lm=localStorage.getItem("qcs-lite-mode");var conn=navigator.connection;var mem=navigator.deviceMemory;if(lm==="on"||(lm!=="off"&&((conn&&(conn.saveData||conn.effectiveType==="2g"||conn.effectiveType==="slow-2g"))||(typeof mem==="number"&&mem<=2))))d.classList.add("lite-mode")}catch(e){}})()`}
        </Script>
        {process.env.NODE_ENV === "production" && (
          <Script id="qcs-sw-register" strategy="afterInteractive">
            {`if(typeof window!=="undefined"&&"serviceWorker" in navigator){(function(){var reg=function(){navigator.serviceWorker.register("/sw.js").catch(function(){})};if(document.readyState==="complete"){reg()}else{window.addEventListener("load",reg)}})()}`}
          </Script>
        )}
        <SplashLoader />
        <BodyCustomCode html={customScripts?.bodyStart} />
        {addBypassLinks && (
          <a className="figma-bypass-link" href="#root">
            Skip to content
          </a>
        )}
        <SessionProvider>
          <GlobalAudioProvider>
            <AdhkarAudioProvider>
              <TourProvider>
                <OfflineBanner />
                <GlobalAuthGate>
                  <div id="root" tabIndex={-1}>
                    {children}
                  </div>
                  <MiniPlayer />
                  <AdhkarMiniPlayer />
                  <PlannerReminderToast />
                  <AdhanAlarmController />
                </GlobalAuthGate>
                <BackToTop />
              </TourProvider>
            </AdhkarAudioProvider>
          </GlobalAudioProvider>
        </SessionProvider>
        <BodyCustomCode html={customScripts?.bodyEnd} />
        <CookieSettingsBar />
        <CookieConsent />
        <AnalyticsGate />
      </body>
    </html>
  )
}
