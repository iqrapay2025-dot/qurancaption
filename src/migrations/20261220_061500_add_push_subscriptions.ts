import { MigrateDownArgs, MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "push_subscriptions" (
      "id" serial PRIMARY KEY NOT NULL,
      "user_id" integer,
      "endpoint" varchar NOT NULL,
      "p256dh" varchar NOT NULL,
      "auth" varchar NOT NULL,
      "user_agent" varchar,
      "enabled" boolean DEFAULT true,
      "last_used_at" timestamp(3) with time zone,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS "push_subscriptions_endpoint_idx"
      ON "push_subscriptions" USING btree ("endpoint");
    CREATE INDEX IF NOT EXISTS "push_subscriptions_user_idx"
      ON "push_subscriptions" USING btree ("user_id");
    CREATE INDEX IF NOT EXISTS "push_subscriptions_enabled_idx"
      ON "push_subscriptions" USING btree ("enabled");
    CREATE INDEX IF NOT EXISTS "push_subscriptions_updated_at_idx"
      ON "push_subscriptions" USING btree ("updated_at");
    CREATE INDEX IF NOT EXISTS "push_subscriptions_created_at_idx"
      ON "push_subscriptions" USING btree ("created_at");

    DO $$ BEGIN
      ALTER TABLE "push_subscriptions"
        ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk"
        FOREIGN KEY ("user_id") REFERENCES "public"."users"("id")
        ON DELETE set null ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    ALTER TABLE "payload_locked_documents_rels"
      ADD COLUMN IF NOT EXISTS "push_subscriptions_id" integer;

    DO $$ BEGIN
      ALTER TABLE "payload_locked_documents_rels"
        ADD CONSTRAINT "payload_locked_documents_rels_push_subscriptions_fk"
        FOREIGN KEY ("push_subscriptions_id") REFERENCES "public"."push_subscriptions"("id")
        ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_push_subscriptions_id_idx"
      ON "payload_locked_documents_rels" USING btree ("push_subscriptions_id");
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "payload_locked_documents_rels_push_subscriptions_id_idx";
    ALTER TABLE IF EXISTS "payload_locked_documents_rels"
      DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_push_subscriptions_fk";
    ALTER TABLE IF EXISTS "payload_locked_documents_rels"
      DROP COLUMN IF EXISTS "push_subscriptions_id";
    DROP TABLE IF EXISTS "push_subscriptions";
  `);
}
