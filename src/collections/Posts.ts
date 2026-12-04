import type { Access, CollectionConfig, Where } from "payload";
import { revalidatePath, revalidateTag } from "next/cache";
import {
  BLOG_CATEGORIES,
  estimateReadingTimeMinutes,
  sanitizeRelatedHref,
  slugifyTitle,
} from "../lib/blog/utils";

const isAdmin: Access = ({ req }) => req.user?.collection === "admins";

const readPosts: Access = ({ req }) => {
  if (req.user?.collection === "admins") return true;
  const nowIso = new Date().toISOString();
  const where: Where = {
    and: [
      { status: { equals: "published" } },
      {
        or: [
          { publishedAt: { less_than_equal: nowIso } },
          { publishedAt: { exists: false } },
        ],
      },
    ],
  };
  return where;
};

function safeRevalidatePost(slug?: string | null, previousSlug?: string | null) {
  try {
    revalidateTag("posts:list", { expire: 0 });
    revalidatePath("/blog");
    if (slug) {
      revalidateTag(`posts:slug:${slug}`, { expire: 0 });
      revalidatePath(`/blog/${slug}`);
    }
    if (previousSlug && previousSlug !== slug) {
      revalidateTag(`posts:slug:${previousSlug}`, { expire: 0 });
      revalidatePath(`/blog/${previousSlug}`);
    }
  } catch {
    // Ignore outside Next.js request/cache context (e.g. unit tests, CLI scripts)
  }
}

export const Posts: CollectionConfig = {
  slug: "posts",
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "category", "status", "publishedAt", "updatedAt"],
    group: "Content",
  },
  access: {
    read: readPosts,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    {
      name: "title",
      type: "text",
      required: true,
      maxLength: 140,
    },
    {
      type: "row",
      fields: [
        {
          name: "status",
          type: "select",
          required: true,
          defaultValue: "draft",
          index: true,
          options: [
            { label: "Draft (hidden from /blog)", value: "draft" },
            { label: "Published (or Scheduled if Published At is in the future)", value: "published" },
          ],
          admin: {
            width: "50%",
          },
        },
        {
          name: "category",
          type: "select",
          required: true,
          defaultValue: "guides",
          index: true,
          options: BLOG_CATEGORIES.map((c) => ({ label: c.label, value: c.value })),
          admin: {
            width: "50%",
          },
        },
      ],
    },
    {
      name: "slug",
      type: "text",
      unique: true,
      index: true,
      admin: {
        position: "sidebar",
        description: "Leave blank to auto-generate from title on save",
      },
    },
    {
      name: "publishedAt",
      type: "date",
      admin: {
        position: "sidebar",
        date: {
          pickerAppearance: "dayAndTime",
          displayFormat: "MMM d, yyyy h:mm a",
        },
        description:
          "Leave blank to publish immediately, or choose a future date & time to schedule. Scheduled posts stay hidden from /blog and the Monday newsletter until that time arrives.",
      },
    },
    {
      name: "excerpt",
      type: "textarea",
      required: true,
      maxLength: 280,
    },
    {
      name: "coverImage",
      type: "upload",
      relationTo: "media",
      required: false,
    },
    {
      name: "content",
      type: "richText",
      required: true,
    },
    {
      name: "authorName",
      type: "text",
      defaultValue: "Aayah Studio Team",
      maxLength: 80,
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "readingTimeMinutes",
      type: "number",
      min: 1,
      max: 60,
      admin: {
        position: "sidebar",
        description: "Auto-estimated from article length if left blank",
      },
    },
    {
      name: "relatedLinkLabel",
      type: "text",
      maxLength: 80,
      admin: {
        description: "Optional button label at bottom of post, e.g. Read Surah Al-Mulk",
      },
    },
    {
      name: "relatedLinkHref",
      type: "text",
      maxLength: 200,
      validate: (val: string | null | undefined) => {
        if (!val || !String(val).trim()) return true;
        return sanitizeRelatedHref(val)
          ? true
          : "Enter a safe internal path (e.g. /quran/67) or https:// URL.";
      },
      admin: {
        description: "Optional internal path (e.g. /quran/67 or /#/editor)",
      },
    },
    {
      name: "newsletterSentAt",
      type: "date",
      index: true,
      access: {
        create: () => false,
        update: () => false,
        read: ({ req }) => req.user?.collection === "admins",
      },
      admin: {
        position: "sidebar",
        readOnly: true,
        description: "Auto-stamped once emailed in the Monday weekly newsletter",
      },
    },
    {
      name: "viewCount",
      type: "number",
      min: 0,
      defaultValue: 0,
      access: { create: () => false, update: () => false },
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "likeCount",
      type: "number",
      min: 0,
      defaultValue: 0,
      access: { create: () => false, update: () => false },
      admin: { readOnly: true, position: "sidebar" },
    },
  ],
  hooks: {
    beforeValidate: [
      ({ data, originalDoc }) => {
        if (!data) return data;

        const rawSlug = typeof data.slug === "string" && data.slug.trim() ? data.slug : data.title;
        if (typeof rawSlug === "string" && rawSlug.trim()) {
          data.slug = slugifyTitle(rawSlug) || `post-${Date.now()}`;
        } else if (!data.slug && !originalDoc?.slug) {
          data.slug = `post-${Date.now()}`;
        }

        const effectiveStatus = data.status ?? originalDoc?.status;
        if (effectiveStatus === "published" && !data.publishedAt && !originalDoc?.publishedAt) {
          data.publishedAt = new Date().toISOString();
        }

        if (
          (data.readingTimeMinutes === undefined || data.readingTimeMinutes === null || data.readingTimeMinutes === "") &&
          (data.content || originalDoc?.content)
        ) {
          data.readingTimeMinutes = estimateReadingTimeMinutes(data.content ?? originalDoc?.content);
        }

        return data;
      },
    ],
    afterChange: [
      ({ doc, previousDoc }) => {
        safeRevalidatePost(doc?.slug, previousDoc?.slug);
      },
    ],
    afterDelete: [
      ({ doc }) => {
        safeRevalidatePost(doc?.slug);
      },
    ],
  },
  versions: false,
};
