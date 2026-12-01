import type { Access, CollectionConfig } from 'payload'
import { revalidatePath, revalidateTag } from 'next/cache'

import { createFolderField, createTagField } from 'payload'

const isAdmin: Access = ({ req }) => req.user?.collection === 'admins'

function revalidateMediaDependents() {
  try {
    revalidateTag('posts:list', { expire: 0 })
    revalidatePath('/blog', 'layout')
  } catch {
    // Ignore outside Next.js request context
  }
}

export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    read: () => true,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  fields: [
    {
      name: 'alt',
      type: 'text',
      required: true,
    },
    createFolderField({ relationTo: 'folders' }),
    createTagField({ relationTo: 'tags' }),
  ],
  hooks: {
    afterChange: [() => revalidateMediaDependents()],
    afterDelete: [() => revalidateMediaDependents()],
  },
  upload: {
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'],
  },
}
