"use client";

import React from "react";
import type {
  TafsirBlock,
  TafsirFootnote,
  TafsirInlineSegment,
} from "@/lib/tafsir/format";

type Props = {
  blocks: TafsirBlock[];
  footnotes: TafsirFootnote[];
  isArabic: boolean;
  fontClass: string;
  surah: number;
  ayah: number;
};

function renderInlines(inlines: TafsirInlineSegment[], isArabic: boolean) {
  return inlines.map((seg, idx) => {
    if (seg.type === "arabic") {
      return (
        <bdi
          key={idx}
          dir="rtl"
          lang="ar"
          className="font-quran inline-block mx-0.5 text-[1.22em] leading-[1.9] text-foreground align-baseline [unicode-bidi:isolate]"
        >
          {seg.text}
        </bdi>
      );
    }
    if (seg.type === "quranRef") {
      return (
        <span key={idx} className="font-quran text-primary/95 dark:text-gold-text px-0.5">
          {seg.text}
        </span>
      );
    }
    if (seg.type === "footnoteRef") {
      return (
        <sup key={idx} className="text-[0.72em] font-sans font-semibold text-primary/80 ms-0.5 select-none">
          [{seg.id}]
        </sup>
      );
    }
    return (
      <React.Fragment key={idx}>
        {isArabic ? <span className="[unicode-bidi:plaintext]">{seg.text}</span> : seg.text}
      </React.Fragment>
    );
  });
}

export function TafsirContent({
  blocks,
  footnotes,
  isArabic,
  fontClass,
  surah,
  ayah,
}: Props) {
  if (blocks.length === 0) {
    return (
      <p className="text-muted-foreground italic text-sm">
        No commentary text available for Surah {surah}, Ayah {ayah}.
      </p>
    );
  }

  return (
    <div
      dir={isArabic ? "rtl" : "ltr"}
      lang={isArabic ? "ar" : "en"}
      className={`${
        isArabic ? "max-w-[70ch] text-right space-y-6" : "max-w-[65ch] text-left space-y-[1em]"
      } mx-auto text-foreground/95 [unicode-bidi:plaintext] ${fontClass}`}
    >
      {blocks.map((block, idx) => {
        if (block.type === "divider") {
          return (
            <hr
              key={idx}
              className="my-4 border-t border-border/60 w-24 mx-auto"
              aria-hidden="true"
            />
          );
        }

        if (block.type === "heading") {
          const Tag = block.level === 3 ? "h3" : "h4";
          return (
            <Tag
              key={idx}
              className={`font-semibold text-foreground tracking-tight pt-3 border-b border-border/40 pb-1.5 ${
                isArabic ? "text-[1.12em] leading-[1.8]" : "text-[1.06em] leading-snug"
              }`}
            >
              {block.inlines.length > 0 ? renderInlines(block.inlines, isArabic) : block.text}
            </Tag>
          );
        }

        if (block.type === "blockquote") {
          if (block.kind === "quran" && block.arabicVerse && !isArabic) {
            return (
              <blockquote
                key={idx}
                className="border-s-2 border-primary/50 bg-muted/25 rounded-e-lg px-4 py-3 my-3 space-y-2"
              >
                <p
                  dir="rtl"
                  lang="ar"
                  className="font-quran text-right text-[1.28em] leading-[2] text-foreground"
                >
                  {block.arabicVerse}
                </p>
                {block.inlines.length > 0 && (
                  <p className="text-[0.92em] leading-[1.6] text-muted-foreground italic">
                    {renderInlines(block.inlines, false)}
                  </p>
                )}
              </blockquote>
            );
          }

          return (
            <blockquote
              key={idx}
              className={`border-s-2 border-primary/50 ps-4 pe-3 py-2 my-3 rounded-e-lg bg-muted/20 text-muted-foreground ${
                isArabic ? "text-[0.94em] leading-[2]" : "text-[0.94em] leading-[1.65] italic"
              }`}
            >
              {block.inlines.length > 0 ? renderInlines(block.inlines, isArabic) : block.text}
            </blockquote>
          );
        }

        if (block.type === "list") {
          return (
            <ul
              key={idx}
              className="list-disc ps-5 space-y-2 marker:text-primary/70"
            >
              {block.items.map((item, liIdx) => (
                <li key={liIdx}>
                  {item.inlines.length > 0 ? renderInlines(item.inlines, isArabic) : item.text}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={idx}>
            {block.inlines.length > 0 ? renderInlines(block.inlines, isArabic) : block.text}
          </p>
        );
      })}

      {footnotes.length > 0 && (
        <aside
          aria-label={isArabic ? "الحواشي والتخريج" : "Editorial Footnotes"}
          className="mt-6 pt-4 border-t border-border/60 space-y-2 text-[0.82em] leading-[1.7] text-muted-foreground"
        >
          <p className="font-semibold text-foreground/80">
            {isArabic ? "الحواشي:" : "Notes:"}
          </p>
          <ol className="space-y-1.5 list-decimal ps-5">
            {footnotes.map((fn) => (
              <li key={fn.id} value={fn.id} className="[unicode-bidi:plaintext]">
                {fn.text}
              </li>
            ))}
          </ol>
        </aside>
      )}
    </div>
  );
}
