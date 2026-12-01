import { MigrateDownArgs, MigrateUpArgs, sql } from "@payloadcms/db-postgres";

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "view_count" numeric DEFAULT 0 NOT NULL;
    ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "like_count" numeric DEFAULT 0 NOT NULL;

    CREATE TABLE IF NOT EXISTS "post_likes" (
      "id" serial PRIMARY KEY NOT NULL,
      "post_id" integer NOT NULL,
      "client_id" varchar(64) NOT NULL,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE INDEX IF NOT EXISTS "post_likes_post_id_idx"
      ON "post_likes" USING btree ("post_id");
    CREATE INDEX IF NOT EXISTS "post_likes_client_id_idx"
      ON "post_likes" USING btree ("client_id");

    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'post_likes_post_id_client_id_unique'
      ) THEN
        ALTER TABLE "post_likes"
          ADD CONSTRAINT "post_likes_post_id_client_id_unique" UNIQUE ("post_id", "client_id");
      END IF;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "post_likes"
        ADD CONSTRAINT "post_likes_post_id_posts_id_fk"
        FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id")
        ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "posts"
        ADD CONSTRAINT "posts_view_count_nonnegative_check" CHECK ("view_count" >= 0);
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "posts"
        ADD CONSTRAINT "posts_like_count_nonnegative_check" CHECK ("like_count" >= 0);
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;
  `);
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Keep engagement records and counts intact on rollback.
}
