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
import { NewsletterSubscribers } from './collections/NewsletterSubscribers'
import { createPayloadEmailAdapter } from './lib/app/payload-email-adapter'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const payloadServerURL = (
  process.env.NODE_ENV === 'production'
    ? process.env.NEXT_PUBLIC_SITE_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : undefined) ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined) ||
      'https://aayahstudio.vercel.app'
    : process.env.PAYLOAD_PUBLIC_SERVER_URL || `http://localhost:${process.env.PORT || 3001}`
).replace(/\/$/, '')

export default buildConfig({
  serverURL: payloadServerURL,
  csrf: Array.from(new Set([payloadServerURL, 'http://localhost:3001', 'http://localhost:3000'])),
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
  email:
    (process.env.BREVO_API_KEY || process.env.RESEND_API_KEY) && process.env.EMAIL_FROM
      ? createPayloadEmailAdapter()
      : undefined,
  admin: {
    user: Admins.slug,
    constrainWidth: true,
    importMap: { baseDir: path.resolve(dirname) },
  },
  i18n: { fallbackLanguage: 'en', supportedLanguages: { en: adminLanguage } },
  collections: [Admins, Media, Folders, Tags, Users, Projects, BillingEvents, UsageVerses, UsageProjects, UsageAutoTime, Posts, NewsletterSubscribers],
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