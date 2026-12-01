import type { Access, CollectionConfig } from 'payload'

const isAdmin: Access = ({ req }) => req.user?.collection === 'admins'

const isSelf: Access = ({ req }) =>
  req.user?.collection === 'users' ? { id: { equals: req.user.id } } : false

const selfOrAdminRead: Access = (args) => (args.req.user?.collection === 'admins' ? true : isSelf(args))

const adminRead = (args: { req?: { user?: { collection?: string } | null } }) =>
  !!(args?.req?.user?.collection === 'admins')

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email', defaultColumns: ['email', 'name', 'blogNewsletterEnabled', 'fridayReminderEnabled', 'createdAt'] },
  auth: { tokenExpiration: 60 * 60 * 24 * 365 },
  access: {
    create: isAdmin,
    read: selfOrAdminRead,
    update: isAdmin,
    delete: isAdmin,
    admin: () => false,
  },
  fields: [
    { name: 'name', type: 'text', maxLength: 80 },
    { name: 'avatarUrl', type: 'text' },
    {
      name: 'googleId',
      type: 'text',
      unique: true,
      index: true,
      access: { create: () => false, update: () => false, read: () => false },
    },
    { name: 'provider', type: 'select', options: ['paystack', 'flutterwave'], access: { create: () => false, update: () => false, read: adminRead } },
    { name: 'customerRef', type: 'text', index: true, access: { create: () => false, update: () => false, read: () => false } },
    { name: 'subscriptionRef', type: 'text', access: { create: () => false, update: () => false, read: () => false } },
    { name: 'emailToken', type: 'text', access: { create: () => false, update: () => false, read: () => false } },
    { name: 'emailTokenExpires', type: 'date', access: { create: () => false, update: () => false, read: () => false } },
    {
      name: 'emailVerified',
      type: 'checkbox',
      defaultValue: false,
      index: true,
      // Readable by the signed-in owner (and admins) so /api/app/auth/me can return it.
      // Never writable from the client; the server writes it with overrideAccess.
      access: { create: () => false, update: () => false, read: ({ req }) => !!req?.user },
    },
    { name: 'emailVerifiedAt', type: 'date', access: { create: () => false, update: () => false, read: adminRead } },
    { name: 'emailVerificationSource', type: 'text', access: { create: () => false, update: () => false, read: adminRead } },
    { name: 'billingStatus', type: 'select', options: ['none', 'active', 'past_due', 'canceled'], defaultValue: 'none', access: { create: () => false, update: () => false, read: adminRead } },
    { name: 'proUntil', type: 'date', access: { create: () => false, update: () => false, read: adminRead } },
    { name: 'cancelAtPeriodEnd', type: 'checkbox', defaultValue: false, access: { create: () => false, update: () => false, read: adminRead } },
    { name: 'presets', type: 'json', access: { create: () => false, update: () => false, read: () => false } },
    { name: 'fridayReminderEnabled', type: 'checkbox', defaultValue: false, index: true },
    { name: 'lastFridayReminderSentAt', type: 'date', access: { create: () => false, update: () => false, read: adminRead } },
    { name: 'blogNewsletterEnabled', type: 'checkbox', defaultValue: false, index: true },
    { name: 'lastBlogNewsletterSentAt', type: 'date', access: { create: () => false, update: () => false, read: adminRead } },
    { name: 'ramadanDailyEnabled', type: 'checkbox', defaultValue: false, index: true },
    { name: 'lastRamadanDailySentAt', type: 'date', access: { create: () => false, update: () => false, read: adminRead } },
    {
      name: 'hasPassword',
      type: 'checkbox',
      defaultValue: true,
      // False only for accounts created through Google sign-in that never set a password.
      // Readable by the signed-in owner; never writable from the client.
      access: { create: () => false, update: () => false, read: ({ req }) => !!req?.user },
    },
  ],
  versions: false,
}