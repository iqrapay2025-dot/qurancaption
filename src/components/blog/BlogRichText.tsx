import React from "react";
import { RichText } from "@payloadcms/richtext-lexical/react";

function isLexicalEditorState(data: unknown): data is { root: Record<string, unknown> } {
  return (
    typeof data === "object" &&
    data !== null &&
    "root" in data &&
    typeof (data as { root?: unknown }).root === "object" &&
    (data as { root?: unknown }).root !== null
  );
}

export function BlogRichText({ data }: { data: unknown }) {
  if (!isLexicalEditorState(data)) {
    return null;
  }

  return (
    <div
      className={[
        "text-base leading-7 text-foreground/90 space-y-4",
        "[&_h1]:mt-8 [&_h1]:mb-4 [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:tracking-tight [&_h1]:text-foreground",
        "[&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:tracking-tight [&_h2]:text-foreground",
        "[&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-foreground",
        "[&_h4]:mt-5 [&_h4]:mb-2 [&_h4]:text-lg [&_h4]:font-semibold [&_h4]:text-foreground",
        "[&_p]:my-4 [&_p]:leading-7",
        "[&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-1.5",
        "[&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:space-y-1.5",
        "[&_li]:leading-7",
        "[&_blockquote]:my-6 [&_blockquote]:border-l-4 [&_blockquote]:border-emerald-600/60 [&_blockquote]:bg-muted/40 [&_blockquote]:px-4 [&_blockquote]:py-3 [&_blockquote]:italic [&_blockquote]:text-muted-foreground [&_blockquote]:rounded-r-lg",
        "[&_a]:text-emerald-700 [&_a]:dark:text-emerald-400 [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:opacity-80",
        "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.875em]",
        "[&_pre]:my-5 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-border [&_pre]:bg-muted [&_pre]:p-4 [&_pre]:text-sm",
        "[&_hr]:my-8 [&_hr]:border-border",
        "[&_img]:my-6 [&_img]:rounded-xl [&_img]:border [&_img]:border-border [&_img]:max-w-full [&_img]:h-auto",
      ].join(" ")}
    >
      <RichText data={data as any} />
    </div>
  );
}
