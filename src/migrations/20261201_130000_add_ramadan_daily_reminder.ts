import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "ramadan_daily_enabled" boolean DEFAULT false;
    ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_ramadan_daily_sent_at" timestamp(3) with time zone;
    CREATE INDEX IF NOT EXISTS "users_ramadan_daily_enabled_idx"
      ON "users" USING btree ("ramadan_daily_enabled");

    ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "ramadan_daily_enabled" boolean DEFAULT false;
    ALTER TABLE "newsletter_subscribers" ADD COLUMN IF NOT EXISTS "last_ramadan_daily_sent_at" timestamp(3) with time zone;
    CREATE INDEX IF NOT EXISTS "newsletter_subscribers_ramadan_daily_enabled_idx"
      ON "newsletter_subscribers" USING btree ("ramadan_daily_enabled");
  `)
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Intentionally a no-op: preserves subscriber preference columns on rollback.
}
