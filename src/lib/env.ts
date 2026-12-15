/** Reads a required environment variable, with a clear error when it's missing. */
export function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return v;
}

export const supabaseUrl = () => env("NEXT_PUBLIC_SUPABASE_URL");
export const supabaseKey = () => env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
/* The public address. NEXT_PUBLIC_SITE_URL wins; on production without it, the real domain (VERCEL_URL is the per-deployment address). */
export const PRODUCTION_URL = "https://www.depod.cc";
export const siteUrl = () =>
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_ENV === "production" ? PRODUCTION_URL : process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
