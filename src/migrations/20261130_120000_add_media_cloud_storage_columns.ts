import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "media" ADD COLUMN IF NOT EXISTS "prefix" varchar DEFAULT '';
    ALTER TABLE "media" ADD COLUMN IF NOT EXISTS "_objectkey" varchar;
    ALTER TABLE "_media_v" ADD COLUMN IF NOT EXISTS "version_prefix" varchar DEFAULT '';
    ALTER TABLE "_media_v" ADD COLUMN IF NOT EXISTS "version__objectkey" varchar;
  `)
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Intentionally a no-op: preserves cloud storage metadata columns on rollback.
}
