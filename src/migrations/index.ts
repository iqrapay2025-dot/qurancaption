import * as migration_20261026_001231_initial from './20261026_001231_initial';
import * as migration_20261026_050307_email_token from './20261026_050307_email_token';
import * as migration_20261026_074644_billing_event_fields from './20261026_074644_billing_event_fields';
import * as migration_20261027_104453_flutterwave_fields from './20261027_104453_flutterwave_fields';
import * as migration_20261029_141240_usage_limits from './20261029_141240_usage_limits';
import * as migration_20261031_133629_flutterwave_provider from './20261031_133629_flutterwave_provider';
import * as migration_20261113_102434_remove_stripe_provider from './20261113_102434_remove_stripe_provider';
import * as migration_20261113_113000_auto_time_usage from './20261113_113000_auto_time_usage';
import * as migration_20261113_160000_email_verification from './20261113_160000_email_verification';
import * as migration_20261119_090000_ensure_user_auth_columns from './20261119_090000_ensure_user_auth_columns';
import * as migration_20261118_153500_add_email_token_expires from './20261118_153500_add_email_token_expires';
import * as migration_20261122_101500_add_user_avatar_url from './20261122_101500_add_user_avatar_url';
import * as migration_20261130_084500_add_blog_newsletter_reminders_and_google_fields from './20261130_084500_add_blog_newsletter_reminders_and_google_fields';
import * as migration_20261130_115000_add_newsletter_subscriber_preferences from './20261130_115000_add_newsletter_subscriber_preferences';
import * as migration_20261130_120000_add_media_cloud_storage_columns from './20261130_120000_add_media_cloud_storage_columns';
import * as migration_20261130_152000_backfill_newsletter_subscribers_from_users from './20261130_152000_backfill_newsletter_subscribers_from_users';
import * as migration_20261201_040000_blog_engagement from './20261201_040000_blog_engagement';
import * as migration_20261201_130000_add_ramadan_daily_reminder from './20261201_130000_add_ramadan_daily_reminder';
import * as migration_20261202_130000_audit_indexes_and_post_likes_rel from './20261202_130000_audit_indexes_and_post_likes_rel';
import * as migration_20261220_061500_add_push_subscriptions from './20261220_061500_add_push_subscriptions';
import * as migration_20261220_063500_push_schedules from './20261220_063500_push_schedules';
import * as migration_20261220_065800_add_push_subscriptions_rels from './20261220_065800_add_push_subscriptions_rels';

export const migrations = [
  {
    up: migration_20261026_001231_initial.up,
    down: migration_20261026_001231_initial.down,
    name: '20261026_001231_initial',
  },
  {
    up: migration_20261026_050307_email_token.up,
    down: migration_20261026_050307_email_token.down,
    name: '20261026_050307_email_token',
  },
  {
    up: migration_20261026_074644_billing_event_fields.up,
    down: migration_20261026_074644_billing_event_fields.down,
    name: '20261026_074644_billing_event_fields',
  },
  {
    up: migration_20261027_104453_flutterwave_fields.up,
    down: migration_20261027_104453_flutterwave_fields.down,
    name: '20261027_104453_flutterwave_fields',
  },
  {
    up: migration_20261029_141240_usage_limits.up,
    down: migration_20261029_141240_usage_limits.down,
    name: '20261029_141240_usage_limits',
  },
  {
    up: migration_20261031_133629_flutterwave_provider.up,
    down: migration_20261031_133629_flutterwave_provider.down,
    name: '20261031_133629_flutterwave_provider',
  },
  {
    up: migration_20261113_102434_remove_stripe_provider.up,
    down: migration_20261113_102434_remove_stripe_provider.down,
    name: '20261113_102434_remove_stripe_provider',
  },
  {
    up: migration_20261113_113000_auto_time_usage.up,
    down: migration_20261113_113000_auto_time_usage.down,
    name: '20261113_113000_auto_time_usage',
  },
  {
    up: migration_20261113_160000_email_verification.up,
    down: migration_20261113_160000_email_verification.down,
    name: '20261113_160000_email_verification',
  },
  {
    up: migration_20261118_153500_add_email_token_expires.up,
    down: migration_20261118_153500_add_email_token_expires.down,
    name: '20261118_153500_add_email_token_expires',
  },
  {
    up: migration_20261119_090000_ensure_user_auth_columns.up,
    down: migration_20261119_090000_ensure_user_auth_columns.down,
    name: '20261119_090000_ensure_user_auth_columns',
  },
  {
    up: migration_20261122_101500_add_user_avatar_url.up,
    down: migration_20261122_101500_add_user_avatar_url.down,
    name: '20261122_101500_add_user_avatar_url',
  },
  {
    up: migration_20261130_084500_add_blog_newsletter_reminders_and_google_fields.up,
    down: migration_20261130_084500_add_blog_newsletter_reminders_and_google_fields.down,
    name: '20261130_084500_add_blog_newsletter_reminders_and_google_fields',
  },
  {
    up: migration_20261130_115000_add_newsletter_subscriber_preferences.up,
    down: migration_20261130_115000_add_newsletter_subscriber_preferences.down,
    name: '20261130_115000_add_newsletter_subscriber_preferences',
  },
  {
    up: migration_20261130_120000_add_media_cloud_storage_columns.up,
    down: migration_20261130_120000_add_media_cloud_storage_columns.down,
    name: '20261130_120000_add_media_cloud_storage_columns',
  },
  {
    up: migration_20261130_152000_backfill_newsletter_subscribers_from_users.up,
    down: migration_20261130_152000_backfill_newsletter_subscribers_from_users.down,
    name: '20261130_152000_backfill_newsletter_subscribers_from_users',
  },
  {
    up: migration_20261201_040000_blog_engagement.up,
    down: migration_20261201_040000_blog_engagement.down,
    name: '20261201_040000_blog_engagement',
  },
  {
    up: migration_20261201_130000_add_ramadan_daily_reminder.up,
    down: migration_20261201_130000_add_ramadan_daily_reminder.down,
    name: '20261201_130000_add_ramadan_daily_reminder',
  },
  {
    up: migration_20261202_130000_audit_indexes_and_post_likes_rel.up,
    down: migration_20261202_130000_audit_indexes_and_post_likes_rel.down,
    name: '20261202_130000_audit_indexes_and_post_likes_rel',
  },
  {
    up: migration_20261220_061500_add_push_subscriptions.up,
    down: migration_20261220_061500_add_push_subscriptions.down,
    name: '20261220_061500_add_push_subscriptions',
  },
  {
    up: migration_20261220_063500_push_schedules.up,
    down: migration_20261220_063500_push_schedules.down,
    name: '20261220_063500_push_schedules',
  },
  {
    up: migration_20261220_065800_add_push_subscriptions_rels.up,
    down: migration_20261220_065800_add_push_subscriptions_rels.down,
    name: '20261220_065800_add_push_subscriptions_rels',
  },
];
