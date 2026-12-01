'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Check, Copy, Eye, Heart, Mail, Share2, X as Close } from 'lucide-react'
import { formatEngagementCount } from '@/lib/blog/utils'

type Props = {
  slug: string
  title: string
  excerpt: string
  shareUrl: string
  viewCount: number
  likeCount: number
  likedByMe?: boolean
  density?: 'compact' | 'article'
  refreshOnMount?: boolean
}

type EngagementSnapshot = {
  viewCount: number
  likeCount: number
  likedByMe: boolean
}

type SocialPlatform =
  | 'whatsapp'
  | 'x'
  | 'facebook'
  | 'telegram'
  | 'linkedin'
  | 'reddit'
  | 'pinterest'
  | 'email'

type SocialLink = {
  label: string
  platform: SocialPlatform
  colorClass: string
  backgroundClass: string
  url: (articleUrl: string, title: string, excerpt: string) => string
}

const socialLinks: SocialLink[] = [
  {
    label: 'WhatsApp',
    platform: 'whatsapp',
    colorClass: 'text-[#25D366]',
    backgroundClass: 'bg-[#25D366]/10',
    url: (articleUrl, title, excerpt) =>
      `https://wa.me/?text=${encodeURIComponent(`${title}\n${excerpt}\n${articleUrl}`)}`,
  },
  {
    label: 'X',
    platform: 'x',
    colorClass: 'text-foreground',
    backgroundClass: 'bg-muted',
    url: (articleUrl: string, title: string) =>
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(articleUrl)}`,
  },
  {
    label: 'Facebook',
    platform: 'facebook',
    colorClass: 'text-[#1877F2]',
    backgroundClass: 'bg-[#1877F2]/10',
    url: (articleUrl: string) =>
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(articleUrl)}`,
  },
  {
    label: 'Telegram',
    platform: 'telegram',
    colorClass: 'text-[#229ED9]',
    backgroundClass: 'bg-[#229ED9]/10',
    url: (articleUrl: string, title: string, excerpt: string) =>
      `https://t.me/share/url?url=${encodeURIComponent(articleUrl)}&text=${encodeURIComponent(`${title} — ${excerpt}`)}`,
  },
  {
    label: 'LinkedIn',
    platform: 'linkedin',
    colorClass: 'text-[#0A66C2]',
    backgroundClass: 'bg-[#0A66C2]/10',
    url: (articleUrl: string) =>
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(articleUrl)}`,
  },
  {
    label: 'Reddit',
    platform: 'reddit',
    colorClass: 'text-[#FF4500]',
    backgroundClass: 'bg-[#FF4500]/10',
    url: (articleUrl: string, title: string) =>
      `https://www.reddit.com/submit?url=${encodeURIComponent(articleUrl)}&title=${encodeURIComponent(title)}`,
  },
  {
    label: 'Pinterest',
    platform: 'pinterest',
    colorClass: 'text-[#BD081C]',
    backgroundClass: 'bg-[#BD081C]/10',
    url: (articleUrl: string, title: string) =>
      `https://www.pinterest.com/pin/create/button/?url=${encodeURIComponent(articleUrl)}&description=${encodeURIComponent(title)}`,
  },
  {
    label: 'Email',
    platform: 'email',
    colorClass: 'text-sky-700 dark:text-sky-300',
    backgroundClass: 'bg-sky-500/10',
    url: (articleUrl: string, title: string, excerpt: string) =>
      `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${excerpt}\n\n${articleUrl}`)}`,
  },
]

function SocialIcon({ platform }: { platform: SocialPlatform }) {
  if (platform === 'email') return <Mail size={20} aria-hidden="true" />

  if (platform === 'whatsapp') {
    return (
      <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
        <path d="M20.52 3.48A11.81 11.81 0 0 0 12.13 0C5.62 0 .31 5.3.31 11.81c0 2.08.55 4.11 1.6 5.9L.22 24l6.44-1.69a11.8 11.8 0 0 0 5.47 1.35h.01c6.51 0 11.81-5.3 11.82-11.81a11.75 11.75 0 0 0-3.44-8.37ZM12.13 21.66a9.82 9.82 0 0 1-5.01-1.37l-.36-.22-3.82 1 1.02-3.72-.24-.38a9.82 9.82 0 0 1-1.51-5.16c0-5.4 4.4-9.79 9.81-9.79a9.73 9.73 0 0 1 6.93 2.87 9.74 9.74 0 0 1 2.87 6.93c0 5.41-4.4 9.81-9.79 9.81Zm5.38-7.35c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.27-.47-2.42-1.5-.9-.8-1.5-1.79-1.67-2.09-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.8.37-.28.3-1.05 1.02-1.05 2.49s1.07 2.89 1.22 3.09c.15.2 2.1 3.2 5.08 4.49.71.31 1.27.5 1.7.64.72.23 1.37.2 1.88.12.57-.09 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
      </svg>
    )
  }

  if (platform === 'x') {
    return (
      <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
        <path d="M18.9 1.15h3.68l-8.04 9.2L24 22.13h-7.41l-5.8-7.58-6.64 7.58H.47l8.6-9.83L0 1.15h7.59l5.24 6.93 6.07-6.93Zm-1.29 18.85h2.04L6.49 3.17H4.3l13.31 16.83Z" />
      </svg>
    )
  }

  if (platform === 'facebook') {
    return (
      <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
        <path d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07c0 6.02 4.39 11.02 10.13 11.93v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.7 4.53-4.7 1.31 0 2.69.24 2.69.24v2.98h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.09 24 18.1 24 12.07Z" />
      </svg>
    )
  }

  if (platform === 'telegram') {
    return (
      <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
        <path d="m23.91 3.79-3.61 17.02c-.27 1.2-.97 1.49-1.97.93l-5.45-4.02-2.63 2.53c-.29.29-.53.53-1.08.53l.39-5.55L19.66 6.9c.43-.39-.09-.61-.67-.22L6.91 14.34l-5.39-1.69c-1.17-.37-1.19-1.17.24-1.73l21.08-8.06c.97-.36 1.82.24 1.07.93Z" />
      </svg>
    )
  }

  if (platform === 'linkedin') {
    return (
      <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
        <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.13 1.45-2.13 2.94v5.67H9.35V8.99h3.42v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.45v6.3ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V8.99h3.56v11.46ZM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.44c.98 0 1.79-.77 1.79-1.72V1.72C24 .77 23.2 0 22.22 0Z" />
      </svg>
    )
  }

  if (platform === 'reddit') {
    return (
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="currentColor" />
        <circle cx="9" cy="11" r="1" fill="white" />
        <circle cx="15" cy="11" r="1" fill="white" />
        <path
          d="M7.5 14.2c2.4 2.3 6.6 2.3 9 0M15.5 6.8l.9-2.9 2.1.6"
          fill="none"
          stroke="white"
          strokeLinecap="round"
          strokeWidth="1.5"
        />
        <circle cx="19" cy="4.3" r="1.1" fill="white" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
      <path d="M12 0a12 12 0 0 0-4.37 23.18c-.02-.94 0-2.07.23-3.1l1.69-7.16s-.42-.85-.42-2.1c0-1.97 1.14-3.44 2.57-3.44 1.21 0 1.8.91 1.8 2 0 1.22-.78 3.05-1.18 4.74-.34 1.42.71 2.58 2.11 2.58 2.54 0 4.51-2.68 4.51-6.55 0-3.42-2.46-5.81-5.97-5.81-4.06 0-6.45 3.05-6.45 6.2 0 1.23.47 2.55 1.06 3.27.12.14.14.27.1.41l-.39 1.58c-.06.25-.2.31-.46.19-1.73-.81-2.81-3.35-2.81-5.39 0-4.39 3.19-8.42 9.2-8.42 4.83 0 8.59 3.44 8.59 8.04 0 4.8-3.03 8.67-7.24 8.67-1.41 0-2.73-.73-3.19-1.59l-.87 3.31c-.31 1.21-1.15 2.72-1.71 3.64A12 12 0 1 0 12 0Z" />
    </svg>
  )
}

export function getBlogClientId(): string {
  const existing = window.localStorage.getItem('qcs-client-id')
  if (
    existing &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(existing)
  ) {
    return existing
  }
  const id = window.crypto.randomUUID()
  window.localStorage.setItem('qcs-client-id', id)
  return id
}

function readLikedPosts(): string[] {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem('qcs-blog-liked') ?? '[]')
    return Array.isArray(raw) ? raw.filter((slug): slug is string => typeof slug === 'string') : []
  } catch {
    return []
  }
}

function writeLikedPost(slug: string, liked: boolean) {
  const likedPosts = new Set(readLikedPosts())
  if (liked) likedPosts.add(slug)
  else likedPosts.delete(slug)
  window.localStorage.setItem('qcs-blog-liked', JSON.stringify([...likedPosts]))
}

export function BlogEngagementBar({
  slug,
  title,
  excerpt,
  shareUrl,
  viewCount,
  likeCount,
  likedByMe = false,
  density = 'compact',
  refreshOnMount = false,
}: Props) {
  const [views, setViews] = useState(viewCount)
  const [likes, setLikes] = useState(likeCount)
  const [liked, setLiked] = useState(likedByMe)
  const [clientId, setClientId] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [shareOpen, setShareOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [canUseNativeShare, setCanUseNativeShare] = useState(false)
  const sharePanelId = useId()
  const shareDialogRef = useRef<HTMLDialogElement>(null)
  const interacted = useRef(false)
  const compact = density === 'compact'

  useEffect(() => {
    const id = getBlogClientId()
    setCanUseNativeShare(typeof navigator.share === 'function')
    setClientId(id)
    const locallyLiked = readLikedPosts().includes(slug)
    setLiked(locallyLiked || likedByMe)
    if (!refreshOnMount) return

    void fetch(
      `/api/blog/engagement?slugs=${encodeURIComponent(slug)}&clientId=${encodeURIComponent(id)}`,
    )
      .then(async (response) => {
        const result = (await response.json()) as {
          posts?: Array<EngagementSnapshot & { slug: string }>
          error?: string
        }
        if (!response.ok) throw new Error(result.error || "Couldn't refresh article engagement.")
        const post = result.posts?.find((entry) => entry.slug === slug)
        if (post && !interacted.current) {
          setViews(post.viewCount)
          setLikes(post.likeCount)
          setLiked(post.likedByMe || locallyLiked)
        }
      })
      .catch((reason: unknown) => {
        console.warn(
          '[blog/engagement] refresh failed:',
          reason instanceof Error ? reason.message : reason,
        )
      })
  }, [refreshOnMount, slug])

  useEffect(() => {
    const dialog = shareDialogRef.current
    if (!dialog) return
    if (shareOpen && !dialog.open) dialog.showModal()
    else if (!shareOpen && dialog.open) dialog.close()
  }, [shareOpen])

  useEffect(() => {
    if (likedByMe && !interacted.current) setLiked(true)
  }, [likedByMe])

  useEffect(() => {
    const onViewCount = (event: Event) => {
      const detail = (event as CustomEvent<{ slug: string; viewCount: number }>).detail
      if (detail.slug === slug && Number.isFinite(detail.viewCount)) setViews(detail.viewCount)
    }
    window.addEventListener('qcs:blog-view-count', onViewCount)
    return () => window.removeEventListener('qcs:blog-view-count', onViewCount)
  }, [slug])

  useEffect(() => {
    if (interacted.current) return
    setViews(viewCount)
    setLikes(likeCount)
  }, [likeCount, viewCount])

  useEffect(() => {
    if (!error && !copied) return
    const timeout = window.setTimeout(() => {
      setError('')
      setCopied(false)
    }, 2400)
    return () => window.clearTimeout(timeout)
  }, [copied, error])

  async function toggleLike() {
    if (pending) return
    setPending(true)
    interacted.current = true
    setError('')
    const previousLiked = liked
    const previousLikes = likes
    const nextLiked = !previousLiked
    const id = clientId || getBlogClientId()
    setClientId(id)
    setLiked(nextLiked)
    setLikes(Math.max(0, previousLikes + (nextLiked ? 1 : -1)))
    try {
      const response = await fetch('/api/blog/like', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, clientId: id, liked: nextLiked }),
      })
      const result = (await response.json()) as {
        liked?: boolean
        likeCount?: number
        error?: string
      }
      if (!response.ok || typeof result.likeCount !== 'number') {
        throw new Error(result.error || 'Your like could not be saved.')
      }
      setLiked(result.liked === true)
      setLikes(Math.max(0, result.likeCount))
      writeLikedPost(slug, result.liked === true)
    } catch (reason) {
      setLiked(previousLiked)
      setLikes(previousLikes)
      setError(reason instanceof Error ? reason.message : 'Your like could not be saved.')
    } finally {
      setPending(false)
    }
  }

  function share() {
    setError('')
    setCopied(false)
    setShareOpen((open) => !open)
  }

  async function shareWithDevice() {
    if (typeof navigator.share !== 'function') return
    try {
      await navigator.share({ title, text: excerpt, url: shareUrl })
      setShareOpen(false)
    } catch (reason) {
      if (reason instanceof Error && reason.name !== 'AbortError') {
        setError("Sharing isn't available right now.")
      }
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setError('')
    } catch {
      setError("Couldn't copy the link. Please try again.")
    }
  }

  const buttonClass =
    'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-wait disabled:opacity-70'

  return (
    <div className={`relative flex flex-wrap items-center ${compact ? 'gap-0.5' : 'gap-2'}`}>
      <span className="inline-flex min-h-11 items-center gap-1.5 px-2" aria-live="polite">
        <Eye size={16} aria-hidden="true" />
        <span>{formatEngagementCount(views)}</span>
      </span>
      <button
        type="button"
        className={`${buttonClass} ${liked ? 'text-rose-600 dark:text-rose-400' : ''}`}
        aria-pressed={liked}
        aria-label={liked ? 'Unlike this article' : 'Like this article'}
        onClick={toggleLike}
        disabled={pending}
      >
        <Heart
          size={16}
          aria-hidden="true"
          className={`transition-transform motion-safe:duration-200 motion-safe:active:scale-75 ${liked ? 'fill-rose-500 text-rose-500 motion-safe:animate-[pulse_220ms_ease-out]' : ''}`}
        />
        <span aria-live="polite">{formatEngagementCount(likes)}</span>
      </button>
      <div className="relative">
        <button
          type="button"
          className={buttonClass}
          aria-label="Share this article"
          aria-expanded={shareOpen}
          aria-controls={sharePanelId}
          onClick={share}
        >
          <Share2 size={16} aria-hidden="true" />
          {!compact && <span>Share</span>}
        </button>
        <dialog
          ref={shareDialogRef}
          id={sharePanelId}
          aria-labelledby={`${sharePanelId}-title`}
          onCancel={() => setShareOpen(false)}
          onClose={() => setShareOpen(false)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setShareOpen(false)
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) setShareOpen(false)
          }}
          className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl border border-border bg-card p-4 text-foreground shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-sm sm:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id={`${sharePanelId}-title`} className="text-sm font-bold">
                Share this article
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Send it to someone who might enjoy it.
              </p>
            </div>
            <button
              type="button"
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label="Close share options"
              onClick={() => setShareOpen(false)}
            >
              <Close size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-4 gap-1">
            {socialLinks.map((item) => (
              <a
                key={item.label}
                href={item.url(shareUrl, title, excerpt)}
                target={item.platform === 'email' ? undefined : '_blank'}
                rel={item.platform === 'email' ? undefined : 'noopener noreferrer'}
                aria-label={`Share on ${item.label}`}
                onClick={() => setShareOpen(false)}
                className="group flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-transparent px-1 py-2 text-center transition-colors hover:border-border hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <span
                  className={`grid size-10 place-items-center rounded-full ${item.backgroundClass} ${item.colorClass} transition-transform group-hover:scale-105`}
                >
                  <SocialIcon platform={item.platform} />
                </span>
                <span className="text-[10px] font-medium leading-tight sm:text-[11px]">
                  {item.label}
                </span>
              </a>
            ))}
          </div>

          <div className="mt-3 space-y-2 border-t border-border pt-3">
            <button
              type="button"
              className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-border bg-background px-3 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              onClick={copyLink}
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                {copied ? (
                  <Check size={16} aria-hidden="true" />
                ) : (
                  <Copy size={16} aria-hidden="true" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-semibold">
                  {copied ? 'Link copied' : 'Copy link'}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                  {shareUrl}
                </span>
              </span>
            </button>
            {canUseNativeShare && (
              <button
                type="button"
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                onClick={shareWithDevice}
              >
                <Share2 size={15} aria-hidden="true" />
                More sharing options
              </button>
            )}
          </div>
        </dialog>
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
  )
}
