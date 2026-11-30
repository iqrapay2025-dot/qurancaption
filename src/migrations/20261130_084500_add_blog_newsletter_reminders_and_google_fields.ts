import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Ensures all schema additions since 20261122_101500_add_user_avatar_url exist in
// production Postgres (Google auth fields, Friday/blog newsletter user flags,
// and the posts + newsletter_subscribers collections). Idempotent so it is safe
// on databases that already received Drizzle dev push or partial changes.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "google_id" varchar;
    CREATE UNIQUE INDEX IF NOT EXISTS "users_google_id_idx" ON "users" USING btree ("google_id");
    ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatar_url" varchar;
    ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "friday_reminder_enabled" boolean DEFAULT false;
    ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_friday_reminder_sent_at" timestamp(3) with time zone;
    ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "blog_newsletter_enabled" boolean DEFAULT false;
    ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_blog_newsletter_sent_at" timestamp(3) with time zone;
    ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "has_password" boolean DEFAULT true;
    UPDATE "users" SET "has_password" = true WHERE "has_password" IS NULL;
    CREATE INDEX IF NOT EXISTS "users_friday_reminder_enabled_idx" ON "users" USING btree ("friday_reminder_enabled");
    CREATE INDEX IF NOT EXISTS "users_blog_newsletter_enabled_idx" ON "users" USING btree ("blog_newsletter_enabled");

    DO $$ BEGIN
      CREATE TYPE "public"."enum_posts_status" AS ENUM('draft', 'published');
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      CREATE TYPE "public"."enum_posts_category" AS ENUM('guides', 'quran', 'hifz', 'adhkar', 'studio');
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      CREATE TYPE "public"."enum_newsletter_subscribers_status" AS ENUM('pending', 'active', 'unsubscribed');
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      CREATE TYPE "public"."enum_newsletter_subscribers_source" AS ENUM('blog-index', 'blog-post');
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    CREATE TABLE IF NOT EXISTS "posts" (
      "id" serial PRIMARY KEY NOT NULL,
      "title" varchar NOT NULL,
      "slug" varchar,
      "status" "enum_posts_status" DEFAULT 'draft' NOT NULL,
      "published_at" timestamp(3) with time zone,
      "category" "enum_posts_category" DEFAULT 'guides' NOT NULL,
      "excerpt" varchar NOT NULL,
      "cover_image_id" integer,
      "content" jsonb NOT NULL,
      "author_name" varchar DEFAULT 'Aayah Studio Team',
      "reading_time_minutes" numeric,
      "related_link_label" varchar,
      "related_link_href" varchar,
      "newsletter_sent_at" timestamp(3) with time zone,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    ALTER TABLE "posts" ADD COLUMN IF NOT EXISTS "newsletter_sent_at" timestamp(3) with time zone;

    CREATE TABLE IF NOT EXISTS "posts_rels" (
      "id" serial PRIMARY KEY NOT NULL,
      "order" integer,
      "parent_id" integer NOT NULL,
      "path" varchar NOT NULL,
      "admins_id" integer,
      "users_id" integer
    );

    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "posts_id" integer;

    CREATE TABLE IF NOT EXISTS "newsletter_subscribers" (
      "id" serial PRIMARY KEY NOT NULL,
      "email" varchar NOT NULL,
      "status" "enum_newsletter_subscribers_status" DEFAULT 'pending' NOT NULL,
      "source" "enum_newsletter_subscribers_source" DEFAULT 'blog-index',
      "confirm_token_hash" varchar,
      "confirm_token_expires" timestamp(3) with time zone,
      "confirmed_at" timestamp(3) with time zone,
      "unsubscribed_at" timestamp(3) with time zone,
      "last_newsletter_sent_at" timestamp(3) with time zone,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE IF NOT EXISTS "newsletter_subscribers_rels" (
      "id" serial PRIMARY KEY NOT NULL,
      "order" integer,
      "parent_id" integer NOT NULL,
      "path" varchar NOT NULL,
      "admins_id" integer,
      "users_id" integer
    );

    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "newsletter_subscribers_id" integer;

    DO $$ BEGIN
      ALTER TABLE "posts" ADD CONSTRAINT "posts_cover_image_id_media_id_fk" FOREIGN KEY ("cover_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "posts_rels" ADD CONSTRAINT "posts_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "posts_rels" ADD CONSTRAINT "posts_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "posts_rels" ADD CONSTRAINT "posts_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "newsletter_subscribers_rels" ADD CONSTRAINT "newsletter_subscribers_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."newsletter_subscribers"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "newsletter_subscribers_rels" ADD CONSTRAINT "newsletter_subscribers_rels_admins_fk" FOREIGN KEY ("admins_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "newsletter_subscribers_rels" ADD CONSTRAINT "newsletter_subscribers_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_posts_fk" FOREIGN KEY ("posts_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_newsletter_subscribers_fk" FOREIGN KEY ("newsletter_subscribers_id") REFERENCES "public"."newsletter_subscribers"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null;
    END $$;

    CREATE INDEX IF NOT EXISTS "posts_category_idx" ON "posts" USING btree ("category");
    CREATE INDEX IF NOT EXISTS "posts_cover_image_idx" ON "posts" USING btree ("cover_image_id");
    CREATE INDEX IF NOT EXISTS "posts_created_at_idx" ON "posts" USING btree ("created_at");
    CREATE INDEX IF NOT EXISTS "posts_newsletter_sent_at_idx" ON "posts" USING btree ("newsletter_sent_at");
    CREATE UNIQUE INDEX IF NOT EXISTS "posts_slug_idx" ON "posts" USING btree ("slug");
    CREATE INDEX IF NOT EXISTS "posts_status_idx" ON "posts" USING btree ("status");
    CREATE INDEX IF NOT EXISTS "posts_updated_at_idx" ON "posts" USING btree ("updated_at");

    CREATE INDEX IF NOT EXISTS "posts_rels_order_idx" ON "posts_rels" USING btree ("order");
    CREATE INDEX IF NOT EXISTS "posts_rels_parent_idx" ON "posts_rels" USING btree ("parent_id");
    CREATE INDEX IF NOT EXISTS "posts_rels_path_idx" ON "posts_rels" USING btree ("path");
    CREATE INDEX IF NOT EXISTS "posts_rels_admins_id_idx" ON "posts_rels" USING btree ("admins_id");
    CREATE INDEX IF NOT EXISTS "posts_rels_users_id_idx" ON "posts_rels" USING btree ("users_id");

    CREATE INDEX IF NOT EXISTS "newsletter_subscribers_created_at_idx" ON "newsletter_subscribers" USING btree ("created_at");
    CREATE UNIQUE INDEX IF NOT EXISTS "newsletter_subscribers_email_idx" ON "newsletter_subscribers" USING btree ("email");
    CREATE INDEX IF NOT EXISTS "newsletter_subscribers_status_idx" ON "newsletter_subscribers" USING btree ("status");
    CREATE INDEX IF NOT EXISTS "newsletter_subscribers_updated_at_idx" ON "newsletter_subscribers" USING btree ("updated_at");

    CREATE INDEX IF NOT EXISTS "newsletter_subscribers_rels_order_idx" ON "newsletter_subscribers_rels" USING btree ("order");
    CREATE INDEX IF NOT EXISTS "newsletter_subscribers_rels_parent_idx" ON "newsletter_subscribers_rels" USING btree ("parent_id");
    CREATE INDEX IF NOT EXISTS "newsletter_subscribers_rels_path_idx" ON "newsletter_subscribers_rels" USING btree ("path");
    CREATE INDEX IF NOT EXISTS "newsletter_subscribers_rels_admins_id_idx" ON "newsletter_subscribers_rels" USING btree ("admins_id");
    CREATE INDEX IF NOT EXISTS "newsletter_subscribers_rels_users_id_idx" ON "newsletter_subscribers_rels" USING btree ("users_id");

    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_posts_id_idx" ON "payload_locked_documents_rels" USING btree ("posts_id");
    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_newsletter_subscribers_id_idx" ON "payload_locked_documents_rels" USING btree ("newsletter_subscribers_id");
  `)
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Intentionally a no-op: this migration repairs schema drift and must never drop user or content tables on rollback.
}
