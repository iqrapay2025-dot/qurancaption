import path from 'path'
import { fileURLToPath } from 'url'
import { buildConfig } from 'payload'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'
import { en as adminLanguage } from '@payloadcms/translations/languages/en'
import { Admins } from './collections/Admins'
import { Media } from './collections/Media'
import { Folders } from './collections/Folders'
import { Tags } from './collections/Tags'
import { Users } from './collections/Users'
import { Projects } from './collections/Projects'
import { BillingEvents } from './collections/BillingEvents'
import { UsageVerses } from './collections/UsageVerses'
import { UsageProjects } from './collections/UsageProjects'
import { UsageAutoTime } from './collections/UsageAutoTime'
import { Posts } from './collections/Posts'

const dirname = path.dirname(fileURLToPath(import.meta.url))

export default buildConfig({
  secret: process.env.PAYLOAD_SECRET || 'aayah-studio-payload-secret-fallback-key-min-32-chars-long',
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || process.env.POSTGRES_URL,
      max: process.env.NODE_ENV === 'production' ? 4 : 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 5000,
    },
  }),
  editor: lexicalEditor(),
  admin: {
    user: Admins.slug,
    constrainWidth: true,
    importMap: { baseDir: path.resolve(dirname) },
  },
  i18n: { fallbackLanguage: 'en', supportedLanguages: { en: adminLanguage } },
  collections: [Admins, Media, Folders, Tags, Users, Projects, BillingEvents, UsageVerses, UsageProjects, UsageAutoTime, Posts],
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  localization: { locales: [{ code: 'en', label: 'English' }], fallback: true, defaultLocale: 'en' },
storage: process.env.BLOB_READ_WRITE_TOKEN
  ? [
      vercelBlobStorage({
        collections: { media: true },
        token: process.env.BLOB_READ_WRITE_TOKEN,
      }),
    ]
  : [],
})