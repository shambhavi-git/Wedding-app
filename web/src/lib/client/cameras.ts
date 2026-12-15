"use client";

/**
 * Every camera the phone lets the browser use: front, back and, where the
 * phone exposes them, the extra back lenses (ultra-wide, telephoto). Names
 * (and so which lens is which) only appear once camera permission is given.
 * iPhones name their lenses ("Back Ultra Wide Camera"); Android usually only
 * says "camera2 0, facing back", so extra lenses there are numbered.
 * The last camera used is remembered on this phone.
 */
export type Facing = "environment" | "user";
export type Cam = {
  id: string;
  /** The phone's name for it (kept to find the camera again if its id changes). */
  label: string;
  /** Which way it looks, when the phone says. */
  facing: Facing | null;
  /** What the lens chip says: 0.5x, 1x, Zoom, Lens n (extra back lens), Selfie (n), Camera n (unknown side). */
  kind: "ultra" | "main" | "tele" | "lens" | "front" | "other";
  n: number;
};

const KEY = "jh:camera";

export type Wanted = { id: string | null; label: string | null; facing: Facing };

export function rememberedCamera(): Wanted {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { id?: string; label?: string; facing?: Facing } | null;
    return { id: v?.id || null, label: v?.label || null, facing: v?.facing === "user" ? "user" : "environment" };
  } catch {
    return { id: null, label: null, facing: "environment" };
  }
}

export function rememberCamera(id: string | null, facing: Facing, label: string | null = null) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, label, facing }));
  } catch {}
}

export function forgetCamera() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

function facingOf(label: string): Facing | null {
  if (/front|facing front|user|selfie|facetime|inner/.test(label)) return "user";
  if (/back|rear|facing back|environment|world|main/.test(label)) return "environment";
  return null;
}

/**
 * The cameras worth offering, in a stable order: back lenses (wide to zoom),
 * then front, then any the phone doesn't describe. iPhone "virtual" cameras
 * (Dual, Triple - they switch lenses by themselves), desk view and infrared /
 * depth sensors are left out when real lenses are listed.
 */
export async function listCameras(): Promise<Cam[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  let all: MediaDeviceInfo[];
  try {
    all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput" && d.deviceId);
  } catch {
    return [];
  }
  const skip = (l: string) => /infrared|\bir\b|depth|desk view/.test(l);
  const virtual = (l: string) => /dual|triple/.test(l);
  const real = all.filter((d) => !skip(d.label.toLowerCase()));
  const list = real.some((d) => !virtual(d.label.toLowerCase())) ? real.filter((d) => !virtual(d.label.toLowerCase())) : real;

  const cams = list.map((d) => {
    const l = d.label.toLowerCase();
    const facing = facingOf(l);
    const ultra = /ultra ?wide|ultrawide|0\.5/.test(l);
    const tele = /tele|zoom/.test(l);
    return { id: d.deviceId, label: d.label, facing, kind: "other" as Cam["kind"], n: 0, rank: ultra ? 0 : tele ? 2 : 1, ultra, tele };
  });
  const side = (f: Facing | null) => (f === "environment" ? 0 : f === "user" ? 1 : 2);
  // Stable sort: the phone's own order breaks ties (its first back camera is
  // normally the main one).
  cams.sort((a, b) => side(a.facing) - side(b.facing) || a.rank - b.rank);

  const backs = cams.filter((c) => c.facing === "environment");
  const fronts = cams.filter((c) => c.facing === "user");
  const unknown = cams.filter((c) => c.facing === null);
  let n = 0;
  for (const c of backs) {
    if (c.ultra) c.kind = "ultra";
    else if (c.tele) c.kind = "tele";
    else {
      n++;
      c.kind = n === 1 ? "main" : "lens";
      c.n = n;
    }
  }
  fronts.forEach((c, i) => {
    c.kind = "front";
    c.n = fronts.length > 1 ? i + 1 : 0;
  });
  unknown.forEach((c, i) => {
    c.kind = "other";
    c.n = i + 1;
  });
  return cams.map(({ id, label, facing, kind, n }) => ({ id, label, facing, kind, n }));
}
