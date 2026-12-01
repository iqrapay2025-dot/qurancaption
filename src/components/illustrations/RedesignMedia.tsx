import React from "react";

export const REDESIGN_PHOTOS = {
  makkahHero: "/images/redesign/makkah-hero.webp",
  madinahDawn: "/images/redesign/madinah-dawn.webp",
  mushafRehal: "/images/redesign/mushaf-rehal.webp",
  ramadanLanterns: "/images/redesign/ramadan-lanterns.webp",
  studioCreator: "/images/redesign/studio-creator.webp",
  courtyardMorning: "/images/redesign/courtyard-morning.webp",
  eveningArchway: "/images/redesign/evening-archway.webp",
  hifzStudy: "/images/redesign/hifz-study.webp",
  mosqueNight: "/images/redesign/mosque-night.webp",
  audioRecitation: "/images/redesign/audio-recitation.webp",
} as const;

interface VisualProps {
  className?: string;
  priority?: boolean;
}

const PhotoSurface: React.FC<{
  src: string;
  alt: string;
  className?: string;
  objectPosition?: string;
  priority?: boolean;
}> = ({ src, alt, className = "w-full h-full", objectPosition = "center", priority = false }) => (
  <img
    src={src}
    alt={alt}
    loading={priority ? "eager" : "lazy"}
    decoding="async"
    fetchPriority={priority ? "high" : "auto"}
    style={{ objectPosition }}
    className={`block object-cover ${className}`}
  />
);

export const MakkahSanctuaryIllustration: React.FC<VisualProps> = ({
  className = "w-full h-full",
  priority = false,
}) => (
  <PhotoSurface
    src={REDESIGN_PHOTOS.makkahHero}
    alt="Masjid al-Haram and the Kaaba in Makkah illuminated at twilight"
    className={className}
    priority={priority}
  />
);

export const MadinahDomeIllustration: React.FC<VisualProps> = ({
  className = "w-full h-full",
  priority = false,
}) => (
  <PhotoSurface
    src={REDESIGN_PHOTOS.madinahDawn}
    alt="Masjid an-Nabawi Green Dome in Madinah at golden sunrise"
    className={className}
    priority={priority}
  />
);

export const MushafRehalIllustration: React.FC<VisualProps> = ({
  className = "w-full h-full",
  priority = false,
}) => (
  <PhotoSurface
    src={REDESIGN_PHOTOS.mushafRehal}
    alt="Open Quran Mushaf resting on a carved walnut rehal in warm morning sunlight"
    className={className}
    priority={priority}
  />
);

export const RamadanLanternsIllustration: React.FC<VisualProps> = ({
  className = "w-full h-full",
  priority = false,
}) => (
  <PhotoSurface
    src={REDESIGN_PHOTOS.ramadanLanterns}
    alt="Handcrafted brass Ramadan fanoos lanterns glowing beneath a stone archway at night"
    className={className}
    priority={priority}
  />
);

export const CaptionStudioMockIllustration: React.FC<VisualProps> = ({
  className = "w-full h-full",
  priority = false,
}) => (
  <PhotoSurface
    src={REDESIGN_PHOTOS.studioCreator}
    alt="Minimalist video editing creator desk with wide monitor, studio headphones, and broadcast microphone"
    className={className}
    priority={priority}
  />
);

export const TimeOfDayBanner: React.FC<{
  variant: "morning" | "evening" | "after-salah" | "sleep" | "ramadan" | "before-sleep";
  className?: string;
}> = ({ variant, className = "w-full h-36" }) => {
  const map: Record<string, { src: string; alt: string }> = {
    morning: {
      src: REDESIGN_PHOTOS.courtyardMorning,
      alt: "Sunlit Islamic marble courtyard at morning sunrise",
    },
    evening: {
      src: REDESIGN_PHOTOS.eveningArchway,
      alt: "Carved stone archway overlooking minarets at golden evening sunset",
    },
    "after-salah": {
      src: REDESIGN_PHOTOS.madinahDawn,
      alt: "Tranquil mosque colonnade courtyard after prayer",
    },
    sleep: {
      src: REDESIGN_PHOTOS.mosqueNight,
      alt: "Grand mosque courtyard glowing peacefully under a starry night sky",
    },
    "before-sleep": {
      src: REDESIGN_PHOTOS.mosqueNight,
      alt: "Grand mosque courtyard glowing peacefully under a starry night sky",
    },
    ramadan: {
      src: REDESIGN_PHOTOS.ramadanLanterns,
      alt: "Handcrafted brass Ramadan lanterns glowing beneath an archway",
    },
  };
  const chosen = map[variant] ?? map.morning;

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <img
        src={chosen.src}
        alt={chosen.alt}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0c1329]/55 via-transparent to-transparent" />
    </div>
  );
};

export const PlannerGrowthIllustration: React.FC<VisualProps> = ({
  className = "w-full h-full",
  priority = false,
}) => (
  <PhotoSurface
    src={REDESIGN_PHOTOS.hifzStudy}
    alt="Sunlit study table with open journal, olive-wood tasbih beads, and Islamic books"
    className={className}
    priority={priority}
  />
);

export const OfflineVaultIllustration: React.FC<VisualProps> = ({
  className = "w-full h-full",
  priority = false,
}) => (
  <PhotoSurface
    src={REDESIGN_PHOTOS.mosqueNight}
    alt="Peaceful illuminated mosque arches at night"
    className={className}
    priority={priority}
  />
);

export const AudioRecitationIllustration: React.FC<VisualProps> = ({
  className = "w-full h-full",
  priority = false,
}) => (
  <PhotoSurface
    src={REDESIGN_PHOTOS.audioRecitation}
    alt="Quiet studio condenser microphone with warm ambient lighting"
    className={className}
    priority={priority}
  />
);

export type RedesignWallpaperId =
  | "makkah-dusk"
  | "emerald-lattice"
  | "navy-starfield"
  | "mashrabiya-white"
  | "madinah-horizon"
  | "crescent-minimal";

export const REDESIGN_WALLPAPER_OPTIONS: {
  id: RedesignWallpaperId;
  label: string;
  tone: "dark" | "light";
  src: string;
}[] = [
  { id: "makkah-dusk", label: "Makkah Twilight", tone: "dark", src: REDESIGN_PHOTOS.makkahHero },
  { id: "emerald-lattice", label: "Courtyard Sunrise", tone: "dark", src: REDESIGN_PHOTOS.courtyardMorning },
  { id: "navy-starfield", label: "Mosque Night Sky", tone: "dark", src: REDESIGN_PHOTOS.mosqueNight },
  { id: "mashrabiya-white", label: "Sunlit Mushaf", tone: "light", src: REDESIGN_PHOTOS.mushafRehal },
  { id: "madinah-horizon", label: "Madinah Dawn", tone: "dark", src: REDESIGN_PHOTOS.madinahDawn },
  { id: "crescent-minimal", label: "Ramadan Lanterns", tone: "dark", src: REDESIGN_PHOTOS.ramadanLanterns },
];

export const IslamicWallpaper: React.FC<{
  id: RedesignWallpaperId;
  className?: string;
}> = ({ id, className = "w-full h-full" }) => {
  const match = REDESIGN_WALLPAPER_OPTIONS.find((w) => w.id === id) || REDESIGN_WALLPAPER_OPTIONS[0];
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <img
        src={match.src}
        alt={match.label}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover"
      />
      <div
        className={`pointer-events-none absolute inset-0 ${
          match.tone === "light"
            ? "bg-gradient-to-b from-white/25 via-transparent to-[#0c1329]/35"
            : "bg-gradient-to-b from-[#0c1329]/35 via-[#0c1329]/20 to-[#0c1329]/65"
        }`}
      />
    </div>
  );
};
