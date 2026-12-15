"use client";

/** Calls our Route Handlers. Errors carry the server's short code. */
export class ApiError extends Error {
  constructor(public code: string, public status: number, public detail?: string) {
    super(code);
  }
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method ?? (opts.body === undefined ? "GET" : "POST"),
      headers: opts.body === undefined ? undefined : { "content-type": "application/json" },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: "same-origin",
      cache: "no-store",
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError("offline", 0);
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new ApiError(String(json.error ?? "server_error"), res.status, json.detail as string | undefined);
  return json as T;
}

/** Friendly, warm text for every error code the server can return. */
const MESSAGES: Record<string, string> = {
  offline: "No signal right now. We'll keep trying - you can carry on.",
  not_signed_in: "Please sign in again.",
  host_sign_in_required: "This needs a confirmed email. Please confirm your email first.",
  auth_failed: "That code didn't work. Please check it and try again.",
  invalid_link: "This invitation link isn't active any more. Please ask the family for the latest one.",
  link_not_open_yet: "This link opens closer to the day. Please try again later.",
  link_expired: "This link has expired. Please ask the family for a new one.",
  removed: "You no longer have access to this wedding. Please speak to the family if this is a mistake.",
  pay_to_unlock: "This wedding isn't unlocked yet. Choose a pack to start setting up and using it.",
  guest_cap_reached: "The guest list is full for now. Please let the family know so they can make room.",
  wedding_closed: "This wedding's app has been closed by the family.",
  wedding_not_open: "The family is still preparing the app. Please try this link again soon.",
  co_host_limit_reached: "Your pack's co-owner places are all taken. Remove one, or upgrade for more.",
  invalid_name: "Please enter your name (up to 80 characters).",
  not_host: "Only the wedding's admins can do this.",
  not_owner: "Only the main owner can do this.",
  not_allowed: "You don't have permission to do this. The main owner can give you access.",
  not_member: "You're not part of this wedding.",
  member_not_found: "We couldn't find that person.",
  media_not_found: "That photo isn't available any more.",
  function_limit_reached: "Your pack covers this many functions. Upgrade to Utsav for every function of the wedding.",
  too_many_co_hosts_for_pack: "This wedding already has more co-owners than that pack allows. Remove some, or choose a bigger pack.",
  too_many_functions_for_pack: "This wedding already has more functions than Rasm covers. Utsav and Shahi include every function.",
  photo_limit_reached: "The wedding's photo space is full. The family can add more from their cockpit.",
  pick_function: "Which function is this photo from?",
  upload_missing: "The photo didn't finish uploading. Retrying…",
  file_rejected: "This file couldn't be used. Please try another photo.",
  invalid_feature: "That section can't be switched.",
  feature_not_in_pack: "This is part of a bigger pack. Upgrade to use it.",
  payments_not_configured: "Payments aren't switched on yet.",
  payment_signature_invalid: "We couldn't confirm that payment. If money was taken, it will be confirmed automatically within minutes.",
  payment_provider_error: "The payment service didn't respond. Please try again.",
  invalid_pack: "Please choose a pack.",
  nothing_to_buy: "Your wedding already has this pack.",
  already_exists: "That already exists.",
  invalid_input: "Some details look off. Please check and try again.",
  invalid_value: "Some details look off. Please check and try again.",
  service_not_configured: "We're putting the final touches on our service. Please try again shortly.",
  server_error: "Something went wrong on our side. Please try again.",
  limit_reached: "A limit has been reached.",
  email_in_use: "That email already has a Jharokha account. Please use another email, or sign in with that one and open the wedding link again.",
  no_admin_invite: "This invitation to be an admin is no longer open. Please ask the couple's family.",
  already_verified: "Your email is already confirmed.",
  feature_locked: "This is part of a bigger pack.",
  handoff_expired: "That code has already been used or has expired.",
  handoff_failed: "We couldn't sign this phone in. Please sign in with your email.",
  order_closed: "This payment can't be changed any more. Please start a new one.",
  utr_already_used: "That UPI transaction ID has already been used. Please check the 12 digits on your receipt.",
  invalid_utr: "The UPI transaction ID has 12 digits - you'll find it on the payment receipt.",
  founder_needs_real_code: "Founder accounts need a real code from the email.",
  test_mode_off: "Real payments are on, so test resets are switched off.",
  has_real_payments: "This wedding has real payments, so it can't be reset.",
  room_not_found: "That chat isn't available.",
  file_too_large: "That file is too large. Please choose a smaller one.",
  invalid_hashtag: "A hashtag can only have letters, numbers and _ (no spaces).",
};

export function friendly(e: unknown): string {
  if (e instanceof ApiError) return MESSAGES[e.code] ?? MESSAGES.server_error;
  if (e instanceof Error && MESSAGES[e.message]) return MESSAGES[e.message];
  return MESSAGES.server_error;
}
