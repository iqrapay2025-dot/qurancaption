import { MigrateDownArgs, MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "push_subscriptions"
      ADD COLUMN IF NOT EXISTS "schedule" jsonb;
    ALTER TABLE "push_subscriptions"
      ADD COLUMN IF NOT EXISTS "last_sent_map" jsonb;
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE IF EXISTS "push_subscriptions"
      DROP COLUMN IF EXISTS "schedule";
    ALTER TABLE IF EXISTS "push_subscriptions"
      DROP COLUMN IF EXISTS "last_sent_map";
  `);
}
