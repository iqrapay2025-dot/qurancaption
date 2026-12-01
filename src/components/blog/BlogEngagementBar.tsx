"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, Heart, Share2, Check, Copy } from "lucide-react";
import { formatEngagementCount } from "@/lib/blog/utils";

type Props = {
  slug: string;
  title: string;
  excerpt: string;
  shareUrl: string;
  viewCount: number;
  likeCount: number;
  likedByMe?: boolean;
  density?: "compact" | "article";
  refreshOnMount?: boolean;
};

type EngagementSnapshot = {
  viewCount: number;
  likeCount: number;
  likedByMe: boolean;
};

const socialLinks = [
  {
    label: "WhatsApp",
    url: (articleUrl: string, title: string, excerpt: string) =>
      `https://wa.me/?text=${encodeURIComponent(`${title}\n${excerpt}\n${articleUrl}`)}`,
  },
  {
    label: "X",
    url: (articleUrl: string, title: string) =>
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(articleUrl)}`,
  },
  {
    label: "Facebook",
    url: (articleUrl: string) =>
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(articleUrl)}`,
  },
  {
    label: "Telegram",
    url: (articleUrl: string, title: string, excerpt: string) =>
      `https://t.me/share/url?url=${encodeURIComponent(articleUrl)}&text=${encodeURIComponent(`${title} — ${excerpt}`)}`,
  },
  {
    label: "LinkedIn",
    url: (articleUrl: string) =>
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(articleUrl)}`,
  },
];

export function getBlogClientId(): string {
  const existing = window.localStorage.getItem("qcs-client-id");
  if (
    existing &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing)
  ) {
    return existing;
  }
  const id = window.crypto.randomUUID();
  window.localStorage.setItem("qcs-client-id", id);
  return id;
}

function readLikedPosts(): string[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem("qcs-blog-liked") ?? "[]");
    return Array.isArray(raw) ? raw.filter((slug): slug is string => typeof slug === "string") : [];
  } catch {
    return [];
  }
}

function writeLikedPost(slug: string, liked: boolean) {
  const likedPosts = new Set(readLikedPosts());
  if (liked) likedPosts.add(slug);
  else likedPosts.delete(slug);
  window.localStorage.setItem("qcs-blog-liked", JSON.stringify([...likedPosts]));
}

export function BlogEngagementBar({
  slug,
  title,
  excerpt,
  shareUrl,
  viewCount,
  likeCount,
  likedByMe = false,
  density = "compact",
  refreshOnMount = false,
}: Props) {
  const [views, setViews] = useState(viewCount);
  const [likes, setLikes] = useState(likeCount);
  const [liked, setLiked] = useState(likedByMe);
  const [clientId, setClientId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const interacted = useRef(false);
  const compact = density === "compact";

  useEffect(() => {
    const id = getBlogClientId();
    setClientId(id);
    const locallyLiked = readLikedPosts().includes(slug);
    setLiked(locallyLiked || likedByMe);
    if (!refreshOnMount) return;

    void fetch(
      `/api/blog/engagement?slugs=${encodeURIComponent(slug)}&clientId=${encodeURIComponent(id)}`,
    )
      .then(async (response) => {
        const result = (await response.json()) as {
          posts?: Array<EngagementSnapshot & { slug: string }>;
          error?: string;
        };
        if (!response.ok) throw new Error(result.error || "Couldn't refresh article engagement.");
        const post = result.posts?.find((entry) => entry.slug === slug);
        if (post && !interacted.current) {
          setViews(post.viewCount);
          setLikes(post.likeCount);
          setLiked(post.likedByMe || locallyLiked);
        }
      })
      .catch((reason: unknown) => {
        console.warn(
          "[blog/engagement] refresh failed:",
          reason instanceof Error ? reason.message : reason,
        );
      });
  }, [refreshOnMount, slug]);

  useEffect(() => {
    if (likedByMe && !interacted.current) setLiked(true);
  }, [likedByMe]);

  useEffect(() => {
    const onViewCount = (event: Event) => {
      const detail = (event as CustomEvent<{ slug: string; viewCount: number }>).detail;
      if (detail.slug === slug && Number.isFinite(detail.viewCount)) setViews(detail.viewCount);
    };
    window.addEventListener("qcs:blog-view-count", onViewCount);
    return () => window.removeEventListener("qcs:blog-view-count", onViewCount);
  }, [slug]);

  useEffect(() => {
    if (interacted.current) return;
    setViews(viewCount);
    setLikes(likeCount);
  }, [likeCount, viewCount]);

  useEffect(() => {
    if (!error && !copied) return;
    const timeout = window.setTimeout(() => {
      setError("");
      setCopied(false);
    }, 2400);
    return () => window.clearTimeout(timeout);
  }, [copied, error]);

  async function toggleLike() {
    if (pending) return;
    setPending(true);
    interacted.current = true;
    setError("");
    const previousLiked = liked;
    const previousLikes = likes;
    const nextLiked = !previousLiked;
    const id = clientId || getBlogClientId();
    setClientId(id);
    setLiked(nextLiked);
    setLikes(Math.max(0, previousLikes + (nextLiked ? 1 : -1)));
    try {
      const response = await fetch("/api/blog/like", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, clientId: id, liked: nextLiked }),
      });
      const result = (await response.json()) as {
        liked?: boolean;
        likeCount?: number;
        error?: string;
      };
      if (!response.ok || typeof result.likeCount !== "number") {
        throw new Error(result.error || "Your like could not be saved.");
      }
      setLiked(result.liked === true);
      setLikes(Math.max(0, result.likeCount));
      writeLikedPost(slug, result.liked === true);
    } catch (reason) {
      setLiked(previousLiked);
      setLikes(previousLikes);
      setError(reason instanceof Error ? reason.message : "Your like could not be saved.");
    } finally {
      setPending(false);
    }
  }

  async function share() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: excerpt, url: shareUrl });
      } catch (reason) {
        if (reason instanceof Error && reason.name !== "AbortError") {
          setError("Sharing isn't available right now.");
        }
      }
      return;
    }
    setShareOpen((open) => !open);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setError("");
    } catch {
      setError("Couldn't copy the link. Please try again.");
    }
  }

  const buttonClass =
    "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-wait disabled:opacity-70";

  return (
    <div className={`relative flex flex-wrap items-center ${compact ? "gap-0.5" : "gap-2"}`}>
      <span className="inline-flex min-h-11 items-center gap-1.5 px-2" aria-live="polite">
        <Eye size={16} aria-hidden="true" />
        <span>{formatEngagementCount(views)}</span>
      </span>
      <button
        type="button"
        className={`${buttonClass} ${liked ? "text-rose-600 dark:text-rose-400" : ""}`}
        aria-pressed={liked}
        aria-label={liked ? "Unlike this article" : "Like this article"}
        onClick={toggleLike}
        disabled={pending}
      >
        <Heart
          size={16}
          aria-hidden="true"
          className={`transition-transform motion-safe:duration-200 motion-safe:active:scale-75 ${liked ? "fill-rose-500 text-rose-500 motion-safe:animate-[pulse_220ms_ease-out]" : ""}`}
        />
        <span aria-live="polite">{formatEngagementCount(likes)}</span>
      </button>
      <div className="relative">
        <button
          type="button"
          className={buttonClass}
          aria-label="Share this article"
          aria-expanded={shareOpen}
          onClick={share}
        >
          <Share2 size={16} aria-hidden="true" />
          {!compact && <span>Share</span>}
        </button>
        {shareOpen && (
          <div
            role="dialog"
            aria-label="Share this article"
            className="absolute right-0 top-full z-30 mt-1 min-w-44 rounded-xl border border-border bg-card p-2 text-sm text-foreground shadow-lg"
          >
            <button
              type="button"
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              onClick={copyLink}
            >
              {copied ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              {copied ? "Copied" : "Copy link"}
            </button>
            {socialLinks.map((item) => (
              <a
                key={item.label}
                href={item.url(shareUrl, title, excerpt)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 items-center rounded-lg px-3 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                {item.label}
              </a>
            ))}
          </div>
        )}
      </div>
      {error && (
        <span role="status" className="basis-full px-2 text-xs text-destructive">
          {error}
        </span>
      )}
      {copied && (
        <span role="status" className="sr-only">
          Copied
        </span>
      )}
    </div>
  );
}
