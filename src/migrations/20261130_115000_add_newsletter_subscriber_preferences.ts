import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  // ALTER TYPE ... ADD VALUE cannot run inside a DO $$ ... EXCEPTION $$ subtransaction block in Postgres.
  await db.execute(sql`
    ALTER TYPE "public"."enum_newsletter_subscribers_source" ADD VALUE IF NOT EXISTS 'tour-modal';
  `)

  await db.execute(sql`
    ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "blog_newsletter_enabled" boolean DEFAULT true;
    ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "friday_reminder_enabled" boolean DEFAULT false;
    ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "last_friday_reminder_sent_at" timestamp(3) with time zone;

    UPDATE "newsletter_subscribers" SET "blog_newsletter_enabled" = true WHERE "blog_newsletter_enabled" IS NULL;

    CREATE INDEX IF NOT EXISTS "newsletter_subscribers_blog_newsletter_enabled_idx"
      ON "newsletter_subscribers" USING btree ("blog_newsletter_enabled");
    CREATE INDEX IF NOT EXISTS "newsletter_subscribers_friday_reminder_enabled_idx"
      ON "newsletter_subscribers" USING btree ("friday_reminder_enabled");
  `)
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Intentionally a no-op: preserves subscriber preference columns on rollback.
}
