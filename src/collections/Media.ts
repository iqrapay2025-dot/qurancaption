import type { CollectionConfig } from 'payload'
import { revalidatePath, revalidateTag } from 'next/cache'

import { createFolderField, createTagField } from 'payload'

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
  upload: true,
}
