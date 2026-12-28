import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { IMAGE_MAX_BYTES } from "../lib/tournamentImage";

// Tournament images in Supabase Storage, over its web API. Files are written only here, with
// a secret key that skips Storage's policies, so callers check who owns the tournament first.

const BUCKET = "tournament-images";
/** How many of a tournament's files are kept, so Undo can bring earlier ones back. */
const KEEP = 10;

const settings = () => {
  const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
  return url && key ? { url: url.replace(/\/+$/, ""), key } : null;
};

/** Whether images can be uploaded where the app is running. */
export const storesImages = () => settings() !== null;

/** Where anyone can see a stored image. */
export function imageUrl(path: string | null): string | null {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  return path && url ? `${url}/storage/v1/object/public/${BUCKET}/${path}` : null;
}

/** A path this tournament's own uploads have, so it can't be pointed at anything else. */
export const isImageOf = (tournamentId: string, path: string) => path.startsWith(`${tournamentId}/`) && /^[a-f0-9-]{36}\.jpg$/.test(path.slice(tournamentId.length + 1));

async function call(method: string, path: string, body?: { type: string; data: BodyInit }) {
  const at = settings();
  if (!at) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Images can’t be uploaded yet." });
  const response = await fetch(`${at.url}/storage/v1/object/${path}`, {
    method,
    headers: { apikey: at.key, Authorization: `Bearer ${at.key}`, ...(body && { "Content-Type": body.type, "Cache-Control": "max-age=31536000" }) },
    body: body?.data,
    signal: AbortSignal.timeout(15_000),
  }).catch((error: unknown) => {
    console.error("Storage couldn't be reached", error);
    return null;
  });
  if (!response?.ok) {
    if (response) console.error(`Storage answered ${response.status} to ${method}`, await response.text().catch(() => ""));
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The image couldn’t be stored. Try again in a moment." });
  }
  return response;
}

const json = (value: unknown) => ({ type: "application/json", data: JSON.stringify(value) });

async function filesOf(tournamentId: string): Promise<string[]> {
  const list = (await (await call("POST", `list/${BUCKET}`, json({ prefix: `${tournamentId}/`, limit: 100, sortBy: { column: "created_at", order: "desc" } }))).json()) as { name: string }[];
  return list.map((f) => `${tournamentId}/${f.name}`);
}

/** Stores a JPEG and returns its path. Every upload has its own, so nothing shows an old copy. */
export async function storeImage(tournamentId: string, base64: string, current: string | null): Promise<string> {
  const data = Buffer.from(base64, "base64");
  if (data.length > IMAGE_MAX_BYTES) throw new TRPCError({ code: "BAD_REQUEST", message: "That image is too large." });
  if (data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) throw new TRPCError({ code: "BAD_REQUEST", message: "Images have to be JPEGs." });
  const path = `${tournamentId}/${randomUUID()}.jpg`;
  await call("POST", `${BUCKET}/${path}`, { type: "image/jpeg", data });
  await removeImages(tournamentId, [path, ...(current ? [current] : [])], KEEP);
  return path;
}

/** Deletes a tournament's files but these and the latest few. The upload or deletion it follows stands even if this fails. */
export async function removeImages(tournamentId: string, except: string[] = [], keep = 0) {
  if (!storesImages()) return;
  try {
    const old = (await filesOf(tournamentId)).slice(keep).filter((path) => !except.includes(path));
    if (old.length > 0) await call("DELETE", BUCKET, json({ prefixes: old }));
  } catch {
    // call() has logged why. The next upload tries again.
  }
}
