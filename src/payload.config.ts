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
import { PostLikes } from './collections/PostLikes'
import { NewsletterSubscribers } from './collections/NewsletterSubscribers'
import { PushSubscriptions } from './collections/PushSubscriptions'
import { createPayloadEmailAdapter } from './lib/app/payload-email-adapter'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const normalizeOrigin = (value?: string | null): string | null => {
  const trimmed = value?.trim()
  if (!trimmed) return null
  try {
    return new URL(trimmed).origin
  } catch {
    return null
  }
}

const withHttps = (host?: string | null): string | undefined => {
  const trimmed = host?.trim()
  if (!trimmed) return undefined
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

const allowedOrigins = Array.from(
  new Set(
    [
      'https://aayahstudio.vercel.app',
      process.env.NEXT_PUBLIC_SITE_URL,
      process.env.PAYLOAD_PUBLIC_SERVER_URL,
      withHttps(process.env.VERCEL_PROJECT_PRODUCTION_URL),
      withHttps(process.env.VERCEL_URL),
      ...(process.env.ALLOWED_ORIGINS?.split(',') ?? []),
      'http://localhost:3001',
      'http://localhost:3000',
    ]
      .map(normalizeOrigin)
      .filter((origin): origin is string => Boolean(origin)),
  ),
)

const payloadSecret = (() => {
  const configured = process.env.PAYLOAD_SECRET?.trim()
  if (process.env.NODE_ENV === 'production') {
    if (!configured || configured.length < 32) {
      throw new Error('PAYLOAD_SECRET must be set (min 32 chars) in production')
    }
    return configured
  }
  return configured || 'aayah-studio-payload-secret-fallback-key-min-32-chars-long'
})()

const databaseUrl =
  process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || process.env.POSTGRES_URL
const databaseConnectionString = databaseUrl?.replace(
  /([?&]sslmode=)(?:prefer|require|verify-ca)(?=(&|#|$))/i,
  (_match, prefix: string) => `${prefix}verify-full`,
)

export default buildConfig({
  serverURL: '',
  csrf: allowedOrigins,
  graphQL: { disable: true },
  secret: payloadSecret,
  db: postgresAdapter({
    push: false,
    pool: {
      connectionString: databaseConnectionString,
      max: Number(process.env.PG_POOL_MAX) || 10,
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
  collections: [
    Admins,
    Media,
    Folders,
    Tags,
    Users,
    Projects,
    BillingEvents,
    UsageVerses,
    UsageProjects,
    UsageAutoTime,
    Posts,
    PostLikes,
    NewsletterSubscribers,
    PushSubscriptions,
  ],
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  localization: { locales: [{ code: 'en', label: 'English' }], fallback: true, defaultLocale: 'en' },
storage: [
  vercelBlobStorage({
    enabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    collections: { media: true },
    token: process.env.BLOB_READ_WRITE_TOKEN,
  }),
],
})
