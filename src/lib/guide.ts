import type { TourId } from "./tours/types";
export { GUIDE_HINT_DISMISSED_KEY, shouldShowGuideHint } from "./guideHint";

export type GuideSectionId =
  | "welcome"
  | "today"
  | "read"
  | "mushaf"
  | "planner"
  | "listen"
  | "adhkar"
  | "daily-ayah"
  | "blog"
  | "editor"
  | "account"
  | "plans"
  | "troubleshooting"
  | "faq";

export type GuideStep = {
  title: string;
  body: string;
  short?: string;
  tourTarget?: string;
  link?: { href: string; label: string };
};

export type GuideIssue = {
  problem: string;
  solution: string;
  category?: "reader" | "audio" | "editor" | "general";
};

export type GuideFaqItem = {
  question: string;
  answer: string;
  category?: "reading" | "audio" | "editor" | "account" | "general";
};

export type GuideSubsection = {
  title: string;
  body: string;
};

export type GuideSection = {
  id: GuideSectionId;
  title: string;
  navTitle: string;
  summary: string;
  subsections?: GuideSubsection[];
  tourId?: TourId;
  tourRoute?: string;
  tourLabel?: string;
  pageHref?: string;
  pageLabel?: string;
};

export const GUIDE_STEPS: GuideStep[] = [
  {
    title: "Choose your verses",
    body: "Pick the surah, Start ayah and End ayah. On the Free plan, a single export can include up to 20 verses. You can also select multiple ranges if you need a longer passage.",
    short: "Pick the surah and ayah range. You can also select multiple ranges for longer passages.",
    tourTarget: '[data-tour="editor-verses-section"]',
  },
  {
    title: "Choose a reciter",
    body: "Pick a reciter in the Recitation section and press Play to preview the audio. If you have Pro, you can also upload your own recitation and time it to each verse.",
    short: "Select a reciter and press Play to preview the audio. Pro users can upload custom audio.",
    tourTarget: '[data-tour="editor-recitation-section"]',
  },
  {
    title: "Choose what appears",
    body: "Keep Arabic text on, then add a Translation, Transliteration, and verse number layer. You can also turn on Tajweed colors and word highlighting (estimated), which shows emphasis while the timing is not exact word-by-word.",
    short: "Toggle Arabic, Translation, Transliteration, verse numbers, Tajweed colors, and word highlights.",
    tourTarget: '[data-tour="editor-layers-section"]',
  },
  {
    title: "Choose a video shape",
    body: "In Canvas size, pick a platform preset such as TikTok, Instagram Reels, YouTube Shorts, YouTube (16:9) or Instagram Square. Turn on Show safe area guide to keep captions clear of on-screen controls.",
    short: "Select a platform preset (Reels, TikTok, YouTube) and toggle the safe area guide.",
    tourTarget: '[data-tour="editor-canvas-section"]',
  },
  {
    title: "Style your captions",
    body: "In Style, choose the Arabic font, Arabic size, Translation size, text colour, background, shadow or outline, alignment, and position. If you have Pro, save your favorite settings as a preset for reuse later.",
    short: "Customize fonts, sizing, colors, shadows, alignment, and position to fit your video look.",
    tourTarget: '[data-tour="editor-style-section"]',
  },
  {
    title: "Export captions, audio or overlay",
    body: "Choose SRT (recommended) or VTT. You can export captions separately or as one combined file, add a timing offset, and download the recitation as a WAV. Pro users can also render a transparent video overlay for use above their own footage.",
    short: "Export SRT, VTT, combined subtitles, recitation WAV, or transparent video overlay.",
    tourTarget: '[data-tour="editor-export-button"]',
  },
  {
    title: "Import into your video editor",
    body: "Follow the import steps for your editor. If you are using an app like CapCut, Premiere, DaVinci or KineMaster, the export format you choose will depend on the editor's subtitle support.",
    short: "Drop your exported captions into CapCut, Premiere, DaVinci, or your favorite video editor.",
    tourTarget: '[data-tour="editor-preview-canvas"]',
    link: { href: "/editors", label: "See editor instructions" },
  },
  {
    title: "Save projects and revisit them",
    body: "You can make your first export without signing up. Create a free account to save projects, return to a draft later, and keep your favorite caption setups without losing progress.",
    short: "Create a free account to save projects automatically and return to your drafts anytime.",
    tourTarget: '[data-tour="editor-save-indicator"]',
  },
];

export const GUIDE_FREE_LIMITS =
  "The Free plan includes up to 3 saved projects, up to 20 verses per export, 40 unique verses exported per month, and SRT/VTT subtitle exports. Own recitation uploads, custom style presets, and transparent video overlays are Pro features.";

export const GUIDE_PRO_FEATURES =
  "Pro adds unlimited projects and verses, custom style presets, uploading your own recitation audio, transparent video overlays, and priority support. It also removes the Free plan limits on saved projects and verse usage.";

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "welcome",
    title: "Welcome to Aayah Studio",
    navTitle: "Welcome",
    summary:
      "Aayah Studio is a complete web platform for reading, listening to, memorizing, and creating beautiful social video captions for the Holy Quran.",
    tourId: "welcome",
    tourRoute: "/",
    tourLabel: "Start Welcome tour",
    pageHref: "/",
    pageLabel: "Visit Home page",
    subsections: [
      {
        title: "Who Aayah Studio is for",
        body: "Aayah Studio is built for readers, students of knowledge, content creators, and anyone who wants to connect with the Holy Quran. Whether you are reading at home, listening on the go, memorizing verses, or crafting Quran video reels for social media, Aayah Studio provides all the tools you need in one place.",
      },
      {
        title: "Core capabilities",
        body: "Read all 114 surahs in authentic Uthmani script with translations and classical tafsirs; track your daily Quran, Adhkar, and Hifz habits on the Today hub; explore practical articles in Journal & Guides; stream recitations in a persistent background player; and design timed video captions for TikTok, Reels, and YouTube.",
      },
    ],
  },
  {
    id: "today",
    title: "Daily Routine (Today Hub)",
    navTitle: "Daily Routine",
    summary:
      "Bring together your Daily Ayah reflection, Quran reading, time-of-day Adhkar, Hifz revision, and weekly Friday Surah Al-Kahf reminders in one calm daily check-in dashboard.",
    tourId: "today",
    tourRoute: "/today",
    tourLabel: "Take Daily Routine tour",
    pageHref: "/today",
    pageLabel: "Open Daily Routine",
    subsections: [
      {
        title: "4-pillar daily check-in & 7-day streak",
        body: "Track your four daily worship anchors—Daily Ayah reflection, Adhkar, Quran reading or listening, and Hifz revision—with a rolling 7-day consistency streak saved privately in your browser.",
      },
      {
        title: "Time-of-day Adhkar & Sunnah cards",
        body: "Automatically suggests Morning, After-Salah, Evening, or Sleep Adhkar based on your local time, and surfaces Friday Surah Al-Kahf or Night Surah Al-Mulk Sunnah quick cards when appropriate.",
      },
      {
        title: "Hifz, bookmarks, offline library & Studio links",
        body: "Check today's Sabaq, Sabqi, and Manzil counts, inspect saved bookmarks and offline downloaded surahs, or jump directly into Caption Studio with today's Ayah preloaded.",
      },
      {
        title: "Weekly Friday Surah Al-Kahf email reminder",
        body: "Signed-in members can opt in for a gentle weekly Friday email containing direct Surah Al-Kahf links (Surah 18 / Mushaf p. 293) and an Ayah of the Day.",
      },
    ],
  },
  {
    id: "read",
    title: "Read the Quran",
    navTitle: "Read Quran",
    summary:
      "Read all 114 surahs in authentic Uthmani script with translations, tajweed coloring, classical tafsir commentaries, ayah audio, bookmarks, and memorization practice.",
    tourId: "quran-reader",
    tourRoute: "/quran/1",
    tourLabel: "Take Reader tour",
    pageHref: "/quran",
    pageLabel: "Open Quran reader",
    subsections: [
      {
        title: "Opening a surah & searching",
        body: "Browse the surah index by revelation order or number, or use the quick search bar to find any surah by its Arabic name, English transliteration, meaning, or surah number (1–114).",
      },
      {
        title: "Translations & reading settings",
        body: "Open the reading settings drawer to personalize your view. Choose your preferred Arabic font script (Amiri Quran, Scheherazade New, Amiri), adjust Arabic and translation text sizes, and toggle transliteration.",
      },
      {
        title: "Tajweed colors",
        body: "Turn on Tajweed coloring in reading settings to highlight recitation rules (ghunnah, idgham, ikhfa, qalqalah, madd) directly inside the Arabic text.",
      },
      {
        title: "Tafsir commentaries",
        body: "Click the Tafsir button on any verse to view verified classical commentaries, including Tafsir Ibn Kathir and Tafsir Al-Muyassar.",
      },
      {
        title: "Ayah audio playback",
        body: "Click the Play button on any ayah to listen to its recitation. Follow along with automatic active verse highlighting and choose between reciters like Mishari Rashid Al-Afasy and Mahmoud Khalil Al-Husary.",
      },
      {
        title: "Bookmarks",
        body: "Click the bookmark icon on any ayah to save it for quick reference. Access all your saved verses anytime from Quran → Bookmarks.",
      },
      {
        title: "Practice & memorization mode (Muraja'a)",
        body: "Click Practice on any verse to open the memorization drawer. Set custom repetition counts (1 to 50 times), interval delays between repetitions, auto-scroll, and text blur/reveal to test your memory without looking.",
      },
      {
        title: "Offline reading",
        body: "Download surahs for offline reading with one click. Aayah Studio stores the Arabic text and translations securely in your browser's local IndexedDB so you can read anytime without internet.",
      },
    ],
  },
  {
    id: "mushaf",
    title: "Madani Mushaf Page View",
    navTitle: "Mushaf View",
    summary:
      "Read the Holy Quran page-by-page in authentic 604-page Madani Mushaf layout with colored Tajweed rules, word-by-word audio, dynamic Basmala font scaling, and dark mode.",
    tourId: "mushaf",
    tourRoute: "/mushaf/1",
    tourLabel: "Take Mushaf tour",
    pageHref: "/mushaf",
    pageLabel: "Open Mushaf View",
    subsections: [
      {
        title: "Authentic 604-page Madani layout",
        body: "Browse the Quran exactly as printed in the classical Madani Mushaf (15 lines per page). Jump directly to any page (1–604), Juz (1–30), or Surah (1–114) with instant search.",
      },
      {
        title: "Word-by-word interactive audio playback",
        body: "Click on any individual word on the page to hear its authentic pronunciation, or trigger full ayah playback. The active word and verse are highlighted in real time.",
      },
      {
        title: "Tajweed rule color coding",
        body: "Enable Tajweed colors in the font settings to visually distinguish recitation rules (ghunnah, ikhfa, idgham, qalqalah, madd) directly on the Arabic text without layout shifts.",
      },
      {
        title: "Dynamic proportional Basmala scaling",
        body: "When you increase or decrease font size in Mushaf settings, the decorative surah header banners and Bismillah dynamically scale in harmony with the verse text.",
      },
      {
        title: "Dedicated dark mode & reciter switching",
        body: "Toggle between Light and Dark mode seamlessly from within the Mushaf header for comfortable night reading, and select your preferred reciter for audio playback.",
      },
    ],
  },
  {
    id: "planner",
    title: "Hifz & Muraja'ah Planner",
    navTitle: "Memorization Planner",
    summary:
      "A systematic Quran memorization and spaced-repetition revision platform based on the traditional Sabaq, Sabqi, and Manzil method with customizable daily paces.",
    tourId: "planner",
    tourRoute: "/planner",
    tourLabel: "Take Planner tour",
    pageHref: "/planner",
    pageLabel: "Open Planner",
    subsections: [
      {
        title: "The Three Daily Tasks (Sabaq, Sabqi, Manzil)",
        body: "Sabaq is today's new lesson portion. Sabqi revises the last 3–7 days of newly memorized lessons. Manzil rotates through your entire cumulative memorization over a 15, 30, or 60-day cycle.",
      },
      {
        title: "Customizable daily lesson sizes & estimated times",
        body: "Choose standard lesson presets (3, 5, 7, 10, or 15 lines/day) or write any custom line count. The planner automatically estimates the daily memorization duration based on Quranic retention rates (~2.2–3.4 min/line).",
      },
      {
        title: "Spaced repetition & rating system",
        body: "After reciting each portion, rate it as Strong, Okay, or Weak. Weak portions reset to 1-day intervals, while Strong portions space out up to 60 days.",
      },
      {
        title: "Practice mode & text masking",
        body: "Practice your new lesson with repeating audio (3x, 5x, 10x, 20x), speed adjustments, and hide Arabic text to test yourself line by line.",
      },
      {
        title: "604-Page Mushaf progress grid & Pace Forecast",
        body: "Track your progress on an interactive 604-page Madani Mushaf grid color-coded by status (New, Learning, Memorized, Weak) with Juz filtering, while your dashboard Pace Forecast displays your plan start date, estimated Hifz finish date, and current Muraja'ah cycle end date.",
      },
      {
        title: "Missed days backlog & backups",
        body: "Never lose unrevised lessons. Overdue tasks enter a Backlog that you can spread over 3, 5, or 7 days. Back up your plan anytime with JSON export and import.",
      },
    ],
  },
  {
    id: "listen",
    title: "Listen to the Quran",
    navTitle: "Listen to Quran",
    summary:
      "Stream full surah recitations by world-renowned reciters with playback speed control, repeat modes, sleep timer, and persistent background playback.",
    tourId: "listen",
    tourRoute: "/listen",
    tourLabel: "Take Listen tour",
    pageHref: "/listen",
    pageLabel: "Open Listen page",
    subsections: [
      {
        title: "Choosing a surah and reciter",
        body: "Select from all 114 surahs and world-class reciters, including Mishari Rashid Al-Afasy, Mahmoud Khalil Al-Husary, AbdulBaset AbdulSamad, Muhammad Siddiq Al-Minshawi, Abu Bakr Al-Shatri, and more.",
      },
      {
        title: "Playback speed & volume",
        body: "Adjust recitation speed between 0.75x, 1x, 1.25x, and 1.5x to suit your listening or revision pace. Control audio volume with mute support.",
      },
      {
        title: "Repeat modes & sleep timer",
        body: "Loop the current surah or autoplay the entire Quran continuously. Set a sleep timer (15, 30, 45, or 60 minutes) to automatically pause playback as you fall asleep.",
      },
      {
        title: "Persistent background mini-player",
        body: "Audio keeps playing seamlessly in the global bottom mini-player as you navigate across the site—reading other surahs, creating captions, or browsing.",
      },
      {
        title: "Saved position & auto-resume",
        body: "Aayah Studio remembers your exact timestamp and surah so you can pick up right where you left off when you return to the Listen page.",
      },
    ],
  },
  {
    id: "adhkar",
    title: "Adhkar, Du'as & Daily Remembrance",
    navTitle: "Daily Adhkar",
    summary:
      "Recite authentic morning & evening supplications, after-salah adhkar, sleep protection, track daily streaks, view hadith evidence, and stay punctual with prayer times.",
    tourId: "adhkar",
    tourRoute: "/adhkar",
    tourLabel: "Take Adhkar tour",
    pageHref: "/adhkar",
    pageLabel: "Open Daily Adhkar",
    subsections: [
      {
        title: "Authentic categories & daily schedule",
        body: "Explore 6 core categories from Hisn al-Muslim: Morning Adhkar (Fajr to sunrise), Evening Adhkar (Asr to sunset), After Salah, Before Sleep, Waking Up, and General Du'as.",
      },
      {
        title: "Digital tap counter & haptic feedback",
        body: "Each dhikr card features a tap counter counting down from the Sunnah repeat goal (e.g. 1x, 3x, 33x, 100x) with subtle haptic vibration on mobile and an automated 'Done ✓' celebration state.",
      },
      {
        title: "Verified hadith references & Sunnah.com links",
        body: "Every supplication includes its authentic source (Sahih al-Bukhari, Sahih Muslim, Abu Dawud, At-Tirmidhi), grading, narrator, virtue, and a direct link to Sunnah.com.",
      },
      {
        title: "Daily streak tracking & today dashboard",
        body: "Keep consistent with your daily remembrance using the automated streak counter and the Today dashboard tracking your 5 post-salah supplication windows.",
      },
      {
        title: "Accurate prayer times & smart reminders",
        body: "View calculated prayer times (Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha) with live countdowns, customizable calculation methods, Asr school, and after-salah reminder offsets.",
      },
      {
        title: "Bilingual search & 100% offline access",
        body: "Search adhkar in Arabic or English with spelling tolerance, and click 'Save Offline' to download all supplications and prayer schedules to your device.",
      },
    ],
  },
  {
    id: "daily-ayah",
    title: "Daily Ayah",
    navTitle: "Daily Ayah",
    summary:
      "Reflect on a handpicked verse every day on the homepage, listen to its recitation, share with rich link preview cards, or download as an image card.",
    pageHref: "/#daily-ayah",
    pageLabel: "View Daily Ayah on Home",
    subsections: [
      {
        title: "Daily inspiration & recitation",
        body: "Discover a daily verse on the homepage complete with authentic Arabic text, English translation, surah reference, and one-click recitation audio.",
      },
      {
        title: "Copying and rich link sharing",
        body: "Click Copy to copy the formatted verse and reference to your clipboard. Click Share to share a dedicated link that generates a rich OpenGraph preview card on WhatsApp, Telegram, X, Facebook, and iMessage.",
      },
      {
        title: "Download as an image card",
        body: "Click Download image to render an elegant 1080x1350 (4:5) card right in your browser. Choose between Light and Dark themes, PNG or JPG format, with gold borders, authentic Arabic typography, and official Aayah Studio branding.",
      },
    ],
  },
  {
    id: "blog",
    title: "Journal & Quran Guides",
    navTitle: "Journal & Guides",
    summary:
      "Read practical articles and step-by-step guides on building daily Quran routines, Hifz memorization, adhkar habits, and caption creation.",
    tourId: "blog",
    tourRoute: "/blog",
    tourLabel: "Take Journal & Guides tour",
    pageHref: "/blog",
    pageLabel: "Open Journal & Guides",
    subsections: [
      {
        title: "Filterable Quran & Hifz topic categories",
        body: "Browse published articles across Guides, Quran, Hifz, Adhkar, and Studio categories under Learn → Journal & Guides to find step-by-step advice tailored to your goal.",
      },
      {
        title: "Distraction-free reading & estimated reading times",
        body: "Every article displays estimated reading time, clear section headings, and clean typography built for calm reading on desktop and mobile.",
      },
      {
        title: "Direct actions into Aayah Studio tools",
        body: "Articles link straight into Today's Routine, the Quran reader, Madani Mushaf view, or Caption Studio so every reflection turns immediately into practice.",
      },
    ],
  },
  {
    id: "editor",
    title: "Make Captions & Videos",
    navTitle: "Caption Editor",
    summary:
      "Create beautifully styled, precisely timed Quran captions for TikTok, Instagram Reels, YouTube Shorts, and full-screen videos in 8 simple steps.",
    tourId: "editor",
    tourRoute: "/#/editor",
    tourLabel: "Take Editor tour",
    pageHref: "/#/editor",
    pageLabel: "Open Caption Editor",
    subsections: [
      {
        title: "8-Step caption workflow",
        body: "Follow the numbered steps in the editor: choose verses, select a reciter, toggle layers (Arabic, translations, transliteration, tajweed), pick platform canvas presets, style typography and shadows, export subtitles (SRT/VTT) or transparent video overlays, and import into your video editor.",
      },
      {
        title: "Platform canvas presets & safe areas",
        body: "Switch between 9:16 (TikTok, Reels, Shorts), 16:9 (YouTube), and 1:1 (Instagram Feed). Turn on the Safe Area guide to ensure your captions are never hidden behind platform icons or comment bars.",
      },
      {
        title: "Transparent video overlay (Pro)",
        body: "Pro users can export transparent video overlays with alpha channel to drop directly on top of their own video footage in CapCut, Premiere Pro, or DaVinci Resolve without having to restyle subtitles.",
      },
    ],
  },
  {
    id: "account",
    title: "Account, Bookmarks & Projects",
    navTitle: "Account & Storage",
    summary:
      "Understand what works as a guest and how signing up enhances your experience.",
    tourId: "bookmarks",
    tourRoute: "/quran/bookmarks",
    tourLabel: "Take Bookmarks tour",
    pageHref: "/quran/bookmarks",
    pageLabel: "Open Bookmarks",
    subsections: [
      {
        title: "Guest access (no account required)",
        body: "You can read the entire Quran, listen to all recitations, use repetition practice, download daily ayah image cards, and export subtitle files without creating an account. Up to 3 projects and all your bookmarks are stored locally in your browser.",
      },
      {
        title: "Free account benefits",
        body: "Create a free account to sync your saved projects to the cloud, access your drafts across different devices, and ensure your work is never lost when clearing browser cookies.",
      },
      {
        title: "Where bookmarks are saved",
        body: "Ayah bookmarks are saved in your browser's persistent storage. They remain available whenever you visit Aayah Studio on that browser and device.",
      },
    ],
  },
  {
    id: "plans",
    title: "Free Plan and Pro",
    navTitle: "Free vs Pro",
    summary:
      "Aayah Studio provides generous free tools for all Muslims and students of knowledge, alongside powerful Pro capabilities for content creators.",
    pageHref: "/pricing",
    pageLabel: "View Pricing Plans",
    subsections: [
      {
        title: "Free plan limits",
        body: GUIDE_FREE_LIMITS,
      },
      {
        title: "Pro features",
        body: GUIDE_PRO_FEATURES,
      },
    ],
  },
  {
    id: "troubleshooting",
    title: "Troubleshooting",
    navTitle: "Troubleshooting",
    summary:
      "Quick answers and solutions for audio streaming, reciters, tafsir loading, video editor subtitle imports, and Arabic fonts.",
  },
  {
    id: "faq",
    title: "Frequently Asked Questions",
    navTitle: "FAQ",
    summary:
      "Common questions about offline reading, installing the app, audio streaming, bookmarks, and caption exports.",
  },
];

export const GUIDE_TROUBLESHOOTING: GuideIssue[] = [
  {
    category: "general",
    problem: "Location permission denied for Prayer Times.",
    solution:
      "If browser location is blocked, Aayah Studio uses your local timezone (e.g. Africa/Lagos) with one-tap city selection. You can also manually search for any city in Settings > Prayer Times or adjust calculation methods.",
  },
  {
    category: "audio",
    problem: "Offline surah audio playback error.",
    solution:
      "When listening offline, verify the surah is fully downloaded in Quran > Offline Downloads. Once cached locally in IndexedDB, audio streams instantly with zero data usage.",
  },
  {
    category: "audio",
    problem: "Audio will not play or stops unexpectedly.",
    solution:
      "Ensure you have a stable internet connection or that the surah was downloaded for offline listening. Mobile browsers often restrict autoplay until user interaction; tap the Play button directly. If an individual audio stream is slow or unavailable, try switching to a different reciter.",
  },
  {
    category: "audio",
    problem: "A specific reciter is not playing or missing.",
    solution:
      "Audio streams are delivered via high-speed CDNs. Occasionally a reciter's remote server may experience temporary downtime. Switch to another reciter (e.g. Mishari Al-Afasy or Mahmoud Al-Husary) or refresh the page.",
  },
  {
    category: "reader",
    problem: "Tafsir will not load.",
    solution:
      "Tafsir commentaries (Ibn Kathir, Al-Muyassar) are fetched on demand. Make sure you are connected to the internet and click the Tafsir button again. If one tafsir does not load, try switching to another available commentary in the drawer.",
  },
  {
    category: "reader",
    problem: "How do I read the Quran offline?",
    solution:
      "Open the Quran reader and click the 'Save offline' button on any surah. The full Arabic text and translations are saved in your browser's local IndexedDB database, allowing you to read even with no internet connection.",
  },
  {
    category: "editor",
    problem: "Captions appear slightly early or late in my video editor.",
    solution:
      "Adjust the Timing offset slider in the editor's Export dialog before downloading, or refine individual verse timings when using your own recitation recording.",
  },
  {
    category: "editor",
    problem: "My own audio does not line up with the ayahs.",
    solution:
      "Use the waveform timing controls in Verses & timing to set or adjust each ayah start and end point, then preview playback before exporting.",
  },
  {
    category: "editor",
    problem: "Verses will not load in the caption editor.",
    solution:
      "Click 'Try again' or choose a smaller verse range to ensure the requested passage loads reliably across your network connection.",
  },
  {
    category: "editor",
    problem: "Arabic appears as boxes or is shaped differently in a video editor.",
    solution:
      "SRT and VTT subtitle files contain only plain text and timestamps, not embedded fonts. Video editors use their own Arabic font engine, which can vary by app. Set your editor's subtitle font to an Arabic-supporting font, or export a transparent video overlay (Pro) to preserve the exact website styling.",
  },
  {
    category: "editor",
    problem: "VTT will not import into my video editing app.",
    solution:
      "Export SRT instead, or use the combined caption file in editors that struggle with VTT timing or multiple subtitle tracks.",
  },
  {
    category: "editor",
    problem: "In CapCut, imported caption tracks move or style together.",
    solution:
      "Use the combined subtitle file, or convert captions to standard text layers if your CapCut version supports it. Preview the imported result before final video render.",
  },
];

export const GUIDE_FAQ: GuideFaqItem[] = [
  {
    category: "general",
    question: "How are prayer times calculated?",
    answer:
      "Prayer times are calculated via the verified AlAdhan astronomical engine based on your coordinates or selected city. You can choose from standard calculation methods (MWL, ISNA, Egypt, Makkah, Karachi, Tehran) and adjust Asr school (Standard / Hanafi).",
  },
  {
    category: "reading",
    question: "Can I play audio for an individual word in the Quran?",
    answer:
      "Yes! In the Mushaf view (/mushaf), simply click or tap on any Arabic word to hear its authentic pronunciation and learn correct articulation.",
  },
  {
    category: "reading",
    question: "What do the Tajweed colors mean?",
    answer:
      "Tajweed colors highlight classical recitation rules: Ghunnah (nasalization), Ikhfa (concealment), Idgham (merging), Qalqalah (echo/bouncing consonants), and Madd (elongation). You can toggle them in reading and Mushaf settings.",
  },
  {
    category: "reading",
    question: "Can I read the Quran offline?",
    answer:
      "Yes! In the Quran reader, click the offline download button on any surah to cache the Arabic text and translations to your device via IndexedDB. You can read them anytime without an active internet connection.",
  },
  {
    category: "general",
    question: "Can I install Aayah Studio on my phone or computer?",
    answer:
      "Yes. Aayah Studio is a Progressive Web App (PWA). On mobile (Safari on iOS or Chrome on Android), tap 'Share' or the browser menu and select 'Add to Home Screen'. On desktop Chrome/Edge, click the install icon in the URL bar to run it as a standalone app.",
  },
  {
    category: "account",
    question: "Where are my bookmarks saved?",
    answer:
      "Bookmarks are saved in your browser's persistent local storage. They remain available whenever you visit Aayah Studio on that browser and device.",
  },
  {
    category: "editor",
    question: "Can I try the caption editor without an account?",
    answer:
      "Yes. You can choose verses, customize typography, preview recitation, and make your first export without signing up. A free account lets you save up to 3 projects and return to them later.",
  },
  {
    category: "editor",
    question: "Can I use my own recitation audio?",
    answer:
      "Yes, with Pro. Upload your own MP3, M4A, or WAV file, then time each ayah to your recording with waveform controls before exporting or previewing.",
  },
  {
    category: "editor",
    question: "Can I download the recitation audio too?",
    answer:
      "Yes. Choose Recitation audio in the Export dialog to download a high-quality WAV audio file for the selected range.",
  },
  {
    category: "editor",
    question: "Can I save my favourite caption styles?",
    answer:
      "Yes, with Pro. Custom style presets allow you to save your font, color, background, shadow, and alignment configuration for reuse across multiple projects.",
  },
  {
    category: "editor",
    question: "Are the caption colors included in SRT or VTT?",
    answer:
      "No. Standard SRT and VTT formats contain only plain text and timestamps. To preserve the exact fonts, colors, and shadows, Pro users can export transparent video overlays.",
  },
  {
    category: "audio",
    question: "Does audio keep playing when I browse to another page?",
    answer:
      "Yes. When you start listening on the Listen page, playback continues seamlessly in the persistent bottom mini-player as you browse other pages like the Quran reader, Guide, or Home.",
  },
  {
    category: "account",
    question: "How do Friday Surah Al-Kahf email reminders work?",
    answer:
      "If you have a free account with a verified email address, you can opt in from the Today hub (/today) or Account Settings to receive a gentle Friday reminder with direct links to Surah Al-Kahf and an Ayah of the Day.",
  },
  {
    category: "general",
    question: "Where can I read Quran study guides and practical articles?",
    answer:
      "Open Learn → Journal & Guides (/blog) for curated articles on building a calm 15-minute Quran routine, Hifz retention tips, daily adhkar, and video caption workflows.",
  },
  {
    category: "general",
    question: "How can I report a mistake or suggest a feature?",
    answer:
      "We take Quranic accuracy very seriously. Click 'Report a mistake' in the footer or email us at support@ayahstudio.app with the surah and ayah number.",
  },
];
