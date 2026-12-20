import { MigrateDownArgs, MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "push_subscriptions_rels" (
      "id" serial PRIMARY KEY NOT NULL,
      "order" integer,
      "parent_id" integer NOT NULL,
      "path" varchar NOT NULL,
      "admins_id" integer,
      "users_id" integer
    );

    CREATE INDEX IF NOT EXISTS "push_subscriptions_rels_order_idx"
      ON "push_subscriptions_rels" USING btree ("order");
    CREATE INDEX IF NOT EXISTS "push_subscriptions_rels_parent_idx"
      ON "push_subscriptions_rels" USING btree ("parent_id");
    CREATE INDEX IF NOT EXISTS "push_subscriptions_rels_path_idx"
      ON "push_subscriptions_rels" USING btree ("path");
    CREATE INDEX IF NOT EXISTS "push_subscriptions_rels_admins_id_idx"
      ON "push_subscriptions_rels" USING btree ("admins_id");
    CREATE INDEX IF NOT EXISTS "push_subscriptions_rels_users_id_idx"
      ON "push_subscriptions_rels" USING btree ("users_id");

    DO $$ BEGIN
      ALTER TABLE "push_subscriptions_rels"
        ADD CONSTRAINT "push_subscriptions_rels_parent_fk"
        FOREIGN KEY ("parent_id") REFERENCES "public"."push_subscriptions"("id")
        ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "push_subscriptions_rels"
        ADD CONSTRAINT "push_subscriptions_rels_admins_fk"
        FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id")
        ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "push_subscriptions_rels"
        ADD CONSTRAINT "push_subscriptions_rels_users_fk"
        FOREIGN KEY ("users_id") REFERENCES "public"."users"("id")
        ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
  `);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP TABLE IF EXISTS "push_subscriptions_rels";
  `);
}
