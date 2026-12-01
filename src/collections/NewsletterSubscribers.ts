import type { Access, CollectionConfig } from "payload";

const isAdmin: Access = ({ req }) => req.user?.collection === "admins";

const adminReadOnly = {
  create: () => false,
  update: () => false,
  read: ({ req }: { req?: { user?: { collection?: string } | null } }) =>
    Boolean(req?.user?.collection === "admins"),
};

const neverAccessible = {
  create: () => false,
  update: () => false,
  read: () => false,
};

export const NewsletterSubscribers: CollectionConfig = {
  slug: "newsletter-subscribers",
  admin: {
    useAsTitle: "email",
    defaultColumns: [
      "email",
      "status",
      "blogNewsletterEnabled",
      "fridayReminderEnabled",
      "source",
      "createdAt",
    ],
    group: "Content",
  },
  access: {
    read: isAdmin,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    {
      name: "email",
      type: "email",
      required: true,
      unique: true,
      index: true,
    },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "pending",
      index: true,
      options: [
        { label: "Pending confirmation", value: "pending" },
        { label: "Active", value: "active" },
        { label: "Unsubscribed", value: "unsubscribed" },
      ],
    },
    {
      name: "source",
      type: "select",
      defaultValue: "blog-index",
      options: [
        { label: "Blog Index", value: "blog-index" },
        { label: "Blog Article", value: "blog-post" },
        { label: "Post-Tour Modal", value: "tour-modal" },
      ],
    },
    {
      name: "blogNewsletterEnabled",
      type: "checkbox",
      defaultValue: true,
      index: true,
    },
    {
      name: "fridayReminderEnabled",
      type: "checkbox",
      defaultValue: false,
      index: true,
    },
    {
      name: "ramadanDailyEnabled",
      type: "checkbox",
      defaultValue: false,
      index: true,
    },
    {
      name: "confirmTokenHash",
      type: "text",
      access: neverAccessible,
    },
    {
      name: "confirmTokenExpires",
      type: "date",
      access: neverAccessible,
    },
    {
      name: "confirmedAt",
      type: "date",
      access: adminReadOnly,
      admin: { readOnly: true },
    },
    {
      name: "unsubscribedAt",
      type: "date",
      access: adminReadOnly,
      admin: { readOnly: true },
    },
    {
      name: "lastNewsletterSentAt",
      type: "date",
      access: adminReadOnly,
      admin: { readOnly: true },
    },
    {
      name: "lastFridayReminderSentAt",
      type: "date",
      access: adminReadOnly,
      admin: { readOnly: true },
    },
    {
      name: "lastRamadanDailySentAt",
      type: "date",
      access: adminReadOnly,
      admin: { readOnly: true },
    },
  ],
  versions: false,
};
