import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    INSERT INTO "newsletter_subscribers" (
      "email",
      "status",
      "source",
      "blog_newsletter_enabled",
      "friday_reminder_enabled",
      "confirmed_at",
      "updated_at",
      "created_at"
    )
    SELECT DISTINCT ON (LOWER(TRIM(u."email")))
      LOWER(TRIM(u."email")),
      'active'::"public"."enum_newsletter_subscribers_status",
      'blog-index'::"public"."enum_newsletter_subscribers_source",
      COALESCE(u."blog_newsletter_enabled", false),
      COALESCE(u."friday_reminder_enabled", false),
      COALESCE(u."email_verified_at", u."updated_at", now()),
      now(),
      COALESCE(u."created_at", now())
    FROM "users" u
    WHERE u."email" IS NOT NULL
      AND TRIM(u."email") <> ''
      AND (u."blog_newsletter_enabled" = true OR u."friday_reminder_enabled" = true)
    ORDER BY LOWER(TRIM(u."email")), u."updated_at" DESC NULLS LAST
    ON CONFLICT ("email") DO UPDATE SET
      "status" = 'active'::"public"."enum_newsletter_subscribers_status",
      "blog_newsletter_enabled" = COALESCE("newsletter_subscribers"."blog_newsletter_enabled", false) OR EXCLUDED."blog_newsletter_enabled",
      "friday_reminder_enabled" = COALESCE("newsletter_subscribers"."friday_reminder_enabled", false) OR EXCLUDED."friday_reminder_enabled",
      "confirmed_at" = COALESCE("newsletter_subscribers"."confirmed_at", EXCLUDED."confirmed_at"),
      "updated_at" = now();
  `)
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Intentionally a no-op: preserves synced subscriber rows on rollback.
}
