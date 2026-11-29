import type { Access, CollectionConfig } from "payload";
import { revalidatePath, revalidateTag } from "next/cache";
import {
  BLOG_CATEGORIES,
  estimateReadingTimeMinutes,
  slugifyTitle,
} from "../lib/blog/utils";

const isAdmin: Access = ({ req }) => req.user?.collection === "admins";

const readPosts: Access = ({ req }) => {
  if (req.user?.collection === "admins") return true;
  return { status: { equals: "published" } };
};

function safeRevalidatePost(slug?: string | null, previousSlug?: string | null) {
  try {
    revalidateTag("posts:list", "max");
    revalidatePath("/blog");
    if (slug) {
      revalidateTag(`posts:slug:${slug}`, "max");
      revalidatePath(`/blog/${slug}`);
    }
    if (previousSlug && previousSlug !== slug) {
      revalidateTag(`posts:slug:${previousSlug}`, "max");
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
      name: "slug",
      type: "text",
      required: true,
      unique: true,
      index: true,
      admin: {
        position: "sidebar",
        description: "Auto-generated from title if left blank",
      },
    },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "draft",
      index: true,
      options: [
        { label: "Draft", value: "draft" },
        { label: "Published", value: "published" },
      ],
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "publishedAt",
      type: "date",
      admin: {
        position: "sidebar",
        description: "Auto-filled when first published",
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
        position: "sidebar",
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
      admin: {
        description: "Optional internal path (e.g. /quran/67 or /#/editor)",
      },
    },
  ],
  hooks: {
    beforeValidate: [
      ({ data, originalDoc }) => {
        if (!data) return data;

        const rawSlug = typeof data.slug === "string" && data.slug.trim() ? data.slug : data.title;
        if (typeof rawSlug === "string" && rawSlug.trim()) {
          data.slug = slugifyTitle(rawSlug);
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
