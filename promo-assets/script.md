# Aayah Studio Promo Video Script (35–40 Seconds)

**Target Formats:** 16:9 (YouTube, X) & 9:16 (TikTok, Instagram Reels, YouTube Shorts, WhatsApp Status)  
**Audio Track:** Gentle nasheed / ambient Islamic melody (no voiceover, text-only rhythm)  
**Visual Style:** Deep navy (`#0c1329` / `#1a2547`), vibrant Islamic emerald (`#2ebd6e` / `#4cd68a`), crisp white text, Figtree typography.

---

## Storyboard & On-Screen Text

### Segment 1: Intro (0:00 – 0:04 | ~4s)
- **Visual:** Smooth zoom-in on the Aayah Studio glowing badge logo (`ayah-badge-dark.png`) on clean navy backdrop.
- **On-Screen Text (Centered, Bold, 6 words):**
  > **Your all-in-one Quran companion.**

---

### Segment 2: The Problem (0:04 – 0:11 | ~7s)
- **Visual:** Cinematic fade across a busy mobile lifestyle, followed by a dimmed phone screen showing scattered habits.
- **On-Screen Text 1 (3 words):**
  > **Struggling to stay consistent?**
- **On-Screen Text 2 (6 words):**
  > **Losing track of your Quran revision?**
- **On-Screen Text 3 (6 words):**
  > **Missing your daily morning adhkar?**

---

### Segment 3: Use Cases & Core Features (0:11 – 0:33 | ~22s)

#### Scene 3A: Quran Reading & Tajweed Mushaf (0:11 – 0:15 | ~4s)
- **Visual:** Mobile screen sliding in showing Surah Al-Fatihah, toggling the Madani Mushaf view with crisp Tajweed color-coding.
- **Headline (4 words):**
  > **Read with Tajweed Colors**
- **On-Screen Caption (7 words):**
  > **Authentic 604-page Madani Mushaf with translations.**
- *Codebase verification:* 100% functional via `/quran` and `/mushaf` with color tajweed toggle.

#### Scene 3B: Quran Audio & Renowned Reciters (0:15 – 0:19 | ~4s)
- **Visual:** Clean audio player playing recitation with ayah-by-ayah active playback bar.
- **Headline (4 words):**
  > **Listen to World Reciters**
- **On-Screen Caption (7 words):**
  > **Crystal-clear recitation at your own pace.**
- *Codebase verification:* 100% functional via `/listen` and surah player.

#### Scene 3C: Daily Adhkar with Audio & Counter (0:19 – 0:24 | ~5s)
- **Visual:** Quick cuts of Morning Adhkar, tapping the interactive counter (12/33) with audio wave animating.
- **Headline (4 words):**
  > **Daily Adhkar & Duas**
- **On-Screen Caption (7 words):**
  > **Interactive tap counter with authentic audio.**
- *Codebase verification:* 100% functional via `/adhkar` (6 categories, 106 adhkar items, Saad Al-Ghamdi & Muhammad Jumu'ah recitations, tactile counter). *Note: Card 34 audio is currently marked "Audio coming soon".*

#### Scene 3D: Hifz & Muraja'ah Planner (0:24 – 0:29 | ~5s)
- **Visual:** The daily planner showing Sabaq (New Lesson), Sabqi (Recent), and Manzil (Revision) with the rating modal (Strong ⭐, Okay 👍, Weak ⚠️).
- **Headline (5 words):**
  > **Smart Hifz Memorization Planner**
- **On-Screen Caption (7 words):**
  > **Organize daily Sabaq, Sabqi, and Manzil.**
- *Codebase verification:* 100% functional via `/planner` with scheduled review intervals and self-assessment grading.

#### Scene 3E: 604-Page Visual Progress Grid (0:29 – 0:33 | ~4s)
- **Visual:** The 604-page interactive Mushaf progress matrix lighting up with emerald completed pages and completion percentages.
- **Headline (4 words):**
  > **Track Every Single Page**
- **On-Screen Caption (7 words):**
  > **Visual 604-page Quran mastery progress map.**
- *Codebase verification:* 100% functional via `/planner/progress`.

---

### Segment 4: Call to Action (0:33 – 0:38 | ~5s)
- **Visual:** Aayah Studio badge with emerald glow, smooth button bounce effect.
- **On-Screen Text 1 (3 words):**
  > **Free to start.**
- **On-Screen Text 2 (3 words):**
  > **Build your habit.**
- **On-Screen URL / Domain (1 line):**
  > **aayahstudio.vercel.app**

---

## Arabic Strings Used in Script & Visuals

Every Arabic string below is copied verbatim from the app's existing codebase data (`src/lib/adhkar/data.ts`, `src/lib/quran/`):

1. **`بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ`**
   - *Source:* `src/lib/quran/` (Bismillah opener for surahs).
   - *Translation:* In the name of Allah, the Entirely Merciful, the Especially Merciful.
2. **`قُلْ هُوَ ٱللَّهُ أَحَدٌ`**
   - *Source:* `src/lib/adhkar/data.ts` (Surah Al-Ikhlas item in Morning/Evening Adhkar).
   - *Translation:* Say, "He is Allah, [who is] One."
3. **`سُبْحَانَ اللَّهِ وَبِحَمْدِهِ`**
   - *Source:* `src/lib/adhkar/data.ts` (Morning Adhkar 100x dhikr).
   - *Translation:* Glory be to Allah and His is the praise.
4. **`سبق` (Sabaq)**
   - *Source:* `src/components/planner/PlannerToday.tsx`
   - *Meaning:* Daily new Quran memorization portion.
5. **`سبقي` (Sabqi)**
   - *Source:* `src/components/planner/PlannerToday.tsx`
   - *Meaning:* Recent revision portion.
6. **`منزل` (Manzil)**
   - *Source:* `src/components/planner/PlannerToday.tsx`
   - *Meaning:* Cumulative cycle revision portion.

---

## Production Video Specifications

| Property | 16:9 Landscape (YouTube / X) | 9:16 Vertical (TikTok / Reels / Status) |
| :--- | :--- | :--- |
| **Resolution** | 1920 × 1080 px | 1080 × 1920 px |
| **Frame Rate** | 30 fps or 60 fps | 30 fps or 60 fps |
| **Duration** | 38 seconds | 38 seconds |
| **Safe Zone** | Centered 80% title-safe area | Keep text within central 1080 × 1400 px area (clear of TikTok icons & caption overlay) |
| **Background Color** | Navy `#0c1329` to `#101c17` gradient | Navy `#0c1329` to `#101c17` gradient |
| **Primary Accent** | Emerald Green `#2ebd6e` | Emerald Green `#2ebd6e` |
| **Text Styling** | Figtree, ExtraBold 56–72pt, White `#FFFFFF` with drop shadow | Figtree, ExtraBold 48–64pt, White `#FFFFFF` with drop shadow |
