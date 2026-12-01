import type { Access, CollectionConfig } from "payload";

const isAdmin: Access = ({ req }) => req.user?.collection === "admins";

export const PostLikes: CollectionConfig = {
  slug: "post-likes",
  admin: {
    useAsTitle: "clientId",
    defaultColumns: ["post", "clientId", "createdAt"],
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
      name: "post",
      type: "relationship",
      relationTo: "posts",
      required: true,
      index: true,
    },
    {
      name: "clientId",
      type: "text",
      required: true,
      maxLength: 64,
      index: true,
    },
  ],
  versions: false,
};
