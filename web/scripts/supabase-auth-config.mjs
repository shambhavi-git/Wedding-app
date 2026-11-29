// Configures Supabase Auth for the app through the Management API:
// anonymous sign-ins (guests), 6-digit email codes with a branded email,
// long sessions, site URL and redirect URLs, and optional custom SMTP.
// Reads web/.env.supabase. Usage: node scripts/supabase-auth-config.mjs [siteUrl]
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const env = Object.fromEntries(
  readFileSync(join(here, "..", ".env.supabase"), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
    }),
);
const siteUrl = process.argv[2] ?? env.SITE_URL;

const email = (heading) => `<!doctype html>
<html><body style="margin:0;background:#f7eedf;font-family:Georgia,serif;color:#3a0c12">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7eedf;padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:460px;background:#fffaf1;border:1px solid #e3c07a;border-radius:20px">
        <tr><td style="background:#3f0a14;border-radius:20px 20px 0 0;padding:22px;text-align:center;color:#e3c07a;letter-spacing:6px;font-size:13px">JHAROKHA</td></tr>
        <tr><td style="padding:30px 28px;text-align:center">
          <p style="margin:0 0 6px;font-size:22px;color:#7a1325">${heading}</p>
          <p style="margin:0 0 22px;font-size:15px;color:#74514a">Enter this code to continue:</p>
          <p style="margin:0 auto 22px;display:inline-block;padding:14px 22px;border:1px solid #e3c07a;border-radius:14px;font-size:32px;letter-spacing:10px;color:#3f0a14;font-family:Arial,sans-serif">{{ .Token }}</p>
          <p style="margin:0;font-size:13px;color:#a78b80">The code works for one hour. If you didn't ask for it, you can safely ignore this email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

const body = {
  external_anonymous_users_enabled: true,
  external_email_enabled: true,
  mailer_otp_length: 6,
  mailer_otp_exp: 3600,
  refresh_token_rotation_enabled: true,
  security_refresh_token_reuse_interval: 60,
  ...(siteUrl ? { site_url: siteUrl, uri_allow_list: `${siteUrl}/**,http://localhost:3000/**` } : {}),
  ...(env.SMTP_PASS
    ? {
        smtp_host: env.SMTP_HOST ?? "smtp-relay.brevo.com",
        smtp_port: env.SMTP_PORT ?? "587",
        smtp_user: env.SMTP_USER,
        smtp_pass: env.SMTP_PASS,
        smtp_admin_email: env.SMTP_SENDER,
        smtp_sender_name: "Jharokha",
        rate_limit_email_sent: 100,
        // Custom email templates need a custom SMTP sender on the free plan.
        mailer_subjects_magic_link: "Your Jharokha sign-in code",
        mailer_templates_magic_link_content: email("Welcome back"),
        mailer_subjects_confirmation: "Your Jharokha sign-in code",
        mailer_templates_confirmation_content: email("Namaste! Let's begin"),
      }
    : {}),
};

const res = await fetch(`https://api.supabase.com/v1/projects/${env.SUPABASE_PROJECT_REF}/config/auth`, {
  method: "PATCH",
  headers: { authorization: `Bearer ${env.SUPABASE_ACCESS_TOKEN}`, "content-type": "application/json" },
  body: JSON.stringify(body),
});
const out = await res.json();
if (!res.ok) {
  console.error("FAILED", res.status, out);
  process.exit(1);
}
for (const k of ["site_url", "external_anonymous_users_enabled", "external_email_enabled", "mailer_otp_length", "mailer_subjects_magic_link", "smtp_host", "refresh_token_rotation_enabled"]) {
  console.log(k.padEnd(36), out[k]);
}
