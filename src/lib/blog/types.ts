export interface BlogCoverImage {
  url: string;
  alt: string;
  width?: number | null;
  height?: number | null;
}

export interface BlogPostSummary {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  category: string;
  authorName: string;
  readingTimeMinutes: number;
  publishedAt: string | null;
  coverImage: BlogCoverImage | null;
  viewCount: number;
  likeCount: number;
  likedByMe: boolean;
}

export interface BlogPostDetail extends BlogPostSummary {
  content: unknown;
  relatedLinkLabel: string | null;
  relatedLinkHref: string | null;
  updatedAt: string | null;
}
