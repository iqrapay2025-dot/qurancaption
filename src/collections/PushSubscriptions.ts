import type { Access, CollectionConfig } from "payload";

const isAdmin: Access = ({ req }) => req.user?.collection === "admins";

export const PushSubscriptions: CollectionConfig = {
  slug: "push-subscriptions",
  admin: {
    useAsTitle: "endpoint",
    defaultColumns: ["user", "enabled", "lastUsedAt", "updatedAt"],
    group: "System",
  },
  access: {
    read: isAdmin,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    {
      name: "user",
      type: "relationship",
      relationTo: "users",
      required: false,
      index: true,
    },
    {
      name: "endpoint",
      type: "text",
      required: true,
      unique: true,
      index: true,
    },
    {
      name: "p256dh",
      type: "text",
      required: true,
    },
    {
      name: "auth",
      type: "text",
      required: true,
    },
    {
      name: "userAgent",
      type: "text",
      required: false,
    },
    {
      name: "enabled",
      type: "checkbox",
      defaultValue: true,
      index: true,
    },
    {
      name: "lastUsedAt",
      type: "date",
      required: false,
    },
    {
      name: "schedule",
      type: "json",
      required: false,
    },
    {
      name: "lastSentMap",
      type: "json",
      required: false,
    },
  ],
  versions: false,
};
