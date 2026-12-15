import "server-only";
import { cookies } from "next/headers";
import { SignJWT, createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { backend, env } from "./env";
import { localEnsureUser, localFindUser, type Claims } from "./db";

/**
 * Sessions live in two httpOnly cookies (access + refresh token), so the
 * browser never holds a token script can read. Production tokens come from
 * Supabase Auth (email/phone OTP for hosts, anonymous sign-in for guests); local
 * mode issues equivalent tokens itself.
 */
const AT = "jh_at";
const RT = "jh_rt";
const YEAR = 60 * 60 * 24 * 400;

export type Session = Claims & { email?: string | null; phone?: string | null; name?: string | null };

type TokenPair = { access_token: string; refresh_token: string };

const cookieOpts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: YEAR,
};

async function setTokens(t: TokenPair) {
  const c = await cookies();
  c.set(AT, t.access_token, cookieOpts);
  c.set(RT, t.refresh_token, cookieOpts);
}

export async function signOut() {
  const c = await cookies();
  c.delete(AT);
  c.delete(RT);
}

// ---------------------------------------------------------------- verification

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
const localKey = () => new TextEncoder().encode(env.localSecret());

/** Why the last local verification failed (error code only, never the token). */
let lastVerifyError = "";

async function verify(token: string): Promise<JWTPayload | null> {
  try {
    if (backend() === "local") return (await jwtVerify(token, localKey())).payload;
    const secret = env.supabaseJwtSecret();
    if (secret) {
      try {
        return (await jwtVerify(token, new TextEncoder().encode(secret))).payload;
      } catch {
        /* fall through to JWKS (asymmetric signing keys) */
      }
    }
    jwks ??= createRemoteJWKSet(new URL(`${env.supabaseUrl()}/auth/v1/.well-known/jwks.json`));
    return (await jwtVerify(token, jwks)).payload;
  } catch (e) {
    lastVerifyError = String((e as { code?: string; name?: string })?.code ?? (e as Error)?.name ?? "unknown");
    if (backend() === "local") return null;
    return verifyWithSupabase(token);
  }
}

/**
 * Last resort when checking the signature here fails (e.g. the signing keys
 * could not be fetched): ask Supabase itself whether this token is valid. The
 * answer is authoritative; the claims are then read from the token.
 */
async function verifyWithSupabase(token: string): Promise<JWTPayload | null> {
  try {
    const res = await fetch(`${env.supabaseUrl()}/auth/v1/user`, {
      headers: { apikey: env.supabaseAnonKey(), authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: string };
    const part = token.split(".")[1];
    if (!user.id || !part) return null;
    const claims = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as JWTPayload;
    if (claims.sub !== user.id || (claims.exp ?? 0) * 1000 < Date.now()) return null;
    return claims;
  } catch {
    return null;
  }
}

function toSession(p: JWTPayload): Session {
  return {
    sub: String(p.sub),
    is_anonymous: Boolean((p as Record<string, unknown>).is_anonymous),
    email: (p as Record<string, unknown>).email as string | undefined,
    phone: (p as Record<string, unknown>).phone as string | undefined,
    // Name from the account the person signed in with (e.g. Google).
    name: String(((p as Record<string, unknown>).user_metadata as Record<string, unknown> | undefined)?.full_name
      ?? ((p as Record<string, unknown>).user_metadata as Record<string, unknown> | undefined)?.name ?? "") || null,
  };
}

/**
 * The current session, refreshing the access token when it has expired.
 * Call from Route Handlers / Server Functions (refreshing sets cookies).
 */
export async function getSession(): Promise<Session | null> {
  if (backend() === "unconfigured") return null;
  const c = await cookies();
  const at = c.get(AT)?.value;
  if (at) {
    const p = await verify(at);
    if (p) return toSession(p);
  }
  const rt = c.get(RT)?.value;
  if (!rt) return null;
  const pair = await refresh(rt);
  if (!pair) return null;
  try {
    await setTokens(pair);
  } catch {
    /* read-only context; the next mutation will refresh */
  }
  const p = await verify(pair.access_token);
  return p ? toSession(p) : null;
}

// ---------------------------------------------------------------- Supabase Auth (GoTrue REST)

async function gotrue<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${env.supabaseUrl()}/auth/v1${path}`, {
    method: "POST",
    headers: { apikey: env.supabaseAnonKey(), "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg = String(json.msg ?? json.error_description ?? json.message ?? "auth_failed");
    throw new AuthError(msg, res.status);
  }
  return json as T;
}

export class AuthError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

async function refresh(rt: string): Promise<TokenPair | null> {
  if (backend() === "local") {
    try {
      const { payload } = await jwtVerify(rt, localKey());
      if (payload.typ !== "refresh") return null;
      return localTokens(String(payload.sub), payload as Record<string, unknown>);
    } catch {
      return null;
    }
  }
  try {
    return await gotrue<TokenPair>("/token?grant_type=refresh_token", { refresh_token: rt });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- local tokens

/** Local mode accepts this code for every sign-in; the screen says so. */
export const LOCAL_OTP = "123456";

async function localTokens(sub: string, extra: Record<string, unknown>): Promise<TokenPair> {
  const claims = {
    is_anonymous: Boolean(extra.is_anonymous),
    email: (extra.email as string) ?? undefined,
    phone: (extra.phone as string) ?? undefined,
    role: "authenticated",
  };
  const access_token = await new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(localKey());
  const refresh_token = await new SignJWT({ ...claims, typ: "refresh" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("400d")
    .sign(localKey());
  return { access_token, refresh_token };
}

// ---------------------------------------------------------------- public API

export type OtpTarget = { email: string } | { phone: string };

/**
 * Sends a sign-in email. With a custom email sender it carries a 6-digit code;
 * with Supabase's default sender it carries a sign-in link that lands on
 * /auth/callback. The app accepts both.
 */
export async function sendOtp(target: OtpTarget, redirectTo?: string) {
  if (backend() === "local") return { localCode: LOCAL_OTP };
  const q = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : "";
  await gotrue(`/otp${q}`, { ...target, create_user: true });
  return {};
}

/** Sign in with tokens from an email link (verified here before use). */
export async function adoptTokens(access_token: string, refresh_token: string): Promise<Session> {
  const p = await verify(access_token);
  if (!p) throw new AuthError(`Token has expired or is invalid${lastVerifyError ? ` (${lastVerifyError})` : ""}`);
  await setTokens({ access_token, refresh_token });
  return toSession(p);
}

export async function verifyOtp(target: OtpTarget, code: string): Promise<Session> {
  if (backend() === "local") {
    if (code !== LOCAL_OTP) throw new AuthError("Token has expired or is invalid");
    const id = (await localFindUser(target)) ?? crypto.randomUUID();
    await localEnsureUser(id, { ...target, anonymous: false });
    const pair = await localTokens(id, { ...target, is_anonymous: false });
    await setTokens(pair);
    return { sub: id, is_anonymous: false, ...target };
  }
  const body = "email" in target ? { type: "email", email: target.email, token: code } : { type: "sms", phone: target.phone, token: code };
  const pair = await gotrue<TokenPair>("/verify", body);
  await setTokens(pair);
  const p = await verify(pair.access_token);
  if (!p) throw new AuthError("auth_failed");
  return toSession(p);
}

/** Guests: a real (anonymous) user, so database policies treat them like anyone else. */
export async function signInAnonymously(): Promise<Session> {
  if (backend() === "local") {
    const id = crypto.randomUUID();
    await localEnsureUser(id, { anonymous: true });
    await setTokens(await localTokens(id, { is_anonymous: true }));
    return { sub: id, is_anonymous: true };
  }
  const pair = await gotrue<TokenPair>("/signup", { data: {} });
  await setTokens(pair);
  const p = await verify(pair.access_token);
  if (!p) throw new AuthError("auth_failed");
  return toSession(p);
}

/** Existing session, or a fresh anonymous one (guests opening a link). */
export async function sessionOrAnonymous(): Promise<Session> {
  return (await getSession()) ?? (await signInAnonymously());
}

// ---------------------------------------------------------------- guest -> verified (admin invites)

/**
 * A guest who joined with only a name confirms an email so they can become an
 * admin. Their account (and everything they did) stays the same; it just
 * stops being anonymous. Sends a code or link to the email.
 */
export async function startEmailUpgrade(email: string, redirectTo: string): Promise<{ localCode?: string }> {
  if (backend() === "local") return { localCode: LOCAL_OTP };
  const at = (await cookies()).get(AT)?.value;
  if (!at) throw new AuthError("not_signed_in", 401);
  const res = await fetch(`${env.supabaseUrl()}/auth/v1/user?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: "PUT",
    headers: { apikey: env.supabaseAnonKey(), authorization: `Bearer ${at}`, "content-type": "application/json" },
    body: JSON.stringify({ email }),
    cache: "no-store",
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const msg = String(json.msg ?? json.error_description ?? json.message ?? "auth_failed");
    if (/already/i.test(msg) || json.error_code === "email_exists") throw new AuthError("email_in_use", 409);
    throw new AuthError(msg, res.status);
  }
  return {};
}

/** Finishes the email confirmation with the code from the email. */
export async function verifyEmailUpgrade(session: Session, email: string, code: string): Promise<Session> {
  if (backend() === "local") {
    if (code !== LOCAL_OTP) throw new AuthError("Token has expired or is invalid");
    const other = await localFindUser({ email });
    if (other && other !== session.sub) throw new AuthError("email_in_use", 409);
    await localEnsureUser(session.sub, { email, anonymous: false });
    await setTokens(await localTokens(session.sub, { email, is_anonymous: false }));
    return { sub: session.sub, is_anonymous: false, email };
  }
  const pair = await gotrue<TokenPair>("/verify", { type: "email_change", email, token: code });
  await setTokens(pair);
  const p = await verify(pair.access_token);
  if (!p) throw new AuthError("auth_failed");
  return toSession(p);
}

// ---------------------------------------------------------------- laptop -> phone handoff

/**
 * Start a session for a host on this device, after the server has checked a
 * one-time handoff code they created while signed in elsewhere. Production asks
 * Supabase Auth for a sign-in link for their email and follows it server-side.
 */
export async function signInAsHost(userId: string, email: string | null): Promise<Session> {
  if (backend() === "local") {
    await setTokens(await localTokens(userId, { is_anonymous: false, email: email ?? undefined }));
    return { sub: userId, is_anonymous: false, email };
  }
  if (!email) throw new AuthError("no_email_on_account");
  const key = env.supabaseServiceKey();
  const res = await fetch(`${env.supabaseUrl()}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ type: "magiclink", email }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { action_link?: string; hashed_token?: string; properties?: { hashed_token?: string } };
  const hashed = json.hashed_token ?? json.properties?.hashed_token;
  let pair: TokenPair | null = null;
  if (res.ok && hashed) {
    pair = await gotrue<TokenPair>("/verify", { type: "magiclink", token_hash: hashed }).catch(() => null);
  }
  if (!pair && json.action_link) {
    const hop = await fetch(json.action_link, { redirect: "manual", cache: "no-store" });
    const frag = new URLSearchParams((hop.headers.get("location") ?? "").split("#")[1] ?? "");
    const at = frag.get("access_token");
    const rt = frag.get("refresh_token");
    if (at && rt) pair = { access_token: at, refresh_token: rt };
  }
  if (!pair) throw new AuthError("handoff_failed");
  await setTokens(pair);
  const p = await verify(pair.access_token);
  if (!p || String(p.sub) !== userId) throw new AuthError("handoff_failed");
  return toSession(p);
}

// ---------------------------------------------------------------- quick test sign-in

/**
 * Test mode only: sign in with just an email (any code), creating the account
 * if needed. Refused for founders, so the founder console stays protected.
 */
export async function quickSignInWithEmail(email: string): Promise<Session> {
  if (backend() === "local") {
    const id = (await localFindUser({ email })) ?? crypto.randomUUID();
    await localEnsureUser(id, { email, anonymous: false });
    await setTokens(await localTokens(id, { email, is_anonymous: false }));
    return { sub: id, is_anonymous: false, email };
  }
  const key = env.supabaseServiceKey();
  const admin = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };
  await fetch(`${env.supabaseUrl()}/auth/v1/admin/users`, {
    method: "POST",
    headers: admin,
    body: JSON.stringify({ email, email_confirm: true }),
    cache: "no-store",
  }); // already exists: fine
  const res = await fetch(`${env.supabaseUrl()}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: admin,
    body: JSON.stringify({ type: "magiclink", email }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; hashed_token?: string; properties?: { hashed_token?: string } };
  if (!res.ok || !json.id) throw new AuthError("auth_failed");
  return signInAsHost(json.id, email);
}
