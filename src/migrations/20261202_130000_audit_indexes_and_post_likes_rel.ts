import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "post_likes_id" integer;

    DO $$ BEGIN
      ALTER TABLE "payload_locked_documents_rels"
        ADD CONSTRAINT "payload_locked_documents_rels_post_likes_fk"
        FOREIGN KEY ("post_likes_id") REFERENCES "public"."post_likes"("id")
        ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_post_likes_id_idx"
      ON "payload_locked_documents_rels" USING btree ("post_likes_id");

    CREATE INDEX IF NOT EXISTS "users_email_token_idx"
      ON "users" USING btree ("email_token");
    CREATE INDEX IF NOT EXISTS "users_billing_status_pro_until_idx"
      ON "users" USING btree ("billing_status", "pro_until");
    CREATE INDEX IF NOT EXISTS "users_subscription_ref_idx"
      ON "users" USING btree ("subscription_ref");

    CREATE INDEX IF NOT EXISTS "billing_events_user_idx"
      ON "billing_events" USING btree ("user");
    CREATE INDEX IF NOT EXISTS "billing_events_reference_idx"
      ON "billing_events" USING btree ("reference");

    CREATE INDEX IF NOT EXISTS "posts_status_published_at_idx"
      ON "posts" USING btree ("status", "published_at" DESC);
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "posts_status_published_at_idx";
    DROP INDEX IF EXISTS "billing_events_reference_idx";
    DROP INDEX IF EXISTS "billing_events_user_idx";
    DROP INDEX IF EXISTS "users_subscription_ref_idx";
    DROP INDEX IF EXISTS "users_billing_status_pro_until_idx";
    DROP INDEX IF EXISTS "users_email_token_idx";
    DROP INDEX IF EXISTS "payload_locked_documents_rels_post_likes_id_idx";
    ALTER TABLE IF EXISTS "payload_locked_documents_rels"
      DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_post_likes_fk";
    ALTER TABLE IF EXISTS "payload_locked_documents_rels"
      DROP COLUMN IF EXISTS "post_likes_id";
  `)
}
