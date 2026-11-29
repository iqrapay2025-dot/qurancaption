import { execSync } from 'child_process';

const hasDb = Boolean(
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.NEON_DATABASE_URL
);

const isVercelPreview = process.env.VERCEL_ENV === 'preview';
const allowPreviewMigrations = process.env.ALLOW_PREVIEW_MIGRATIONS === 'true';

if (isVercelPreview && !allowPreviewMigrations) {
  console.log(
    'Skipping payload migrate: Vercel Preview build detected (set ALLOW_PREVIEW_MIGRATIONS=true only if using a dedicated preview database).'
  );
} else if (hasDb) {
  console.log('Running Payload database migrations...');
  try {
    execSync('npx payload migrate --force-accept-warning', { stdio: 'inherit' });
  } catch (error) {
    console.warn('Payload migration notice:', error?.message || error);
  }
} else {
  console.log('Skipping payload migrate: No database connection URL (DATABASE_URL / POSTGRES_URL) found in build environment.');
}

console.log('Running Next.js production build...');
execSync('npx next build', { stdio: 'inherit' });
