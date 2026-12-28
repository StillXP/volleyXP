import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { imageUrl, isImageOf, removeImages, storeImage, storesImages } from "../imageStorage";

const jpeg = (size = 10) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(size)]).toString("base64");
const files = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `f${i}.jpg` }));
const fetched = vi.fn();
let stored: { name: string }[] = [];

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://abc.supabase.co/");
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_x");
  vi.stubGlobal("fetch", fetched);
  vi.spyOn(console, "error").mockImplementation(() => {});
  stored = [];
  fetched.mockReset().mockImplementation(async (url: string) => Response.json(url.includes("/list/") ? stored : {}));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const calls = () => fetched.mock.calls.map(([url, init]) => `${(init as RequestInit).method} ${url}`);

describe("storing an image", () => {
  it("puts it under the tournament with a name of its own", async () => {
    const path = await storeImage("t1", jpeg(), null);
    expect(isImageOf("t1", path)).toBe(true);
    expect(calls()[0]).toBe(`POST https://abc.supabase.co/storage/v1/object/tournament-images/${path}`);
    expect((fetched.mock.calls[0]![1] as RequestInit).headers).toMatchObject({ apikey: "sb_secret_x", "Content-Type": "image/jpeg" });
    expect(imageUrl(path)).toBe(`https://abc.supabase.co/storage/v1/object/public/tournament-images/${path}`);
    expect(await storeImage("t1", jpeg(), null)).not.toBe(path);
  });

  it("refuses anything but a JPEG, or one that is too large, before sending it", async () => {
    await expect(storeImage("t1", Buffer.from("<svg onload=x>").toString("base64"), null)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(storeImage("t1", jpeg(1_000_000), null)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(fetched).not.toHaveBeenCalled();
  });

  it("keeps the latest ten and the one showing, and deletes the rest", async () => {
    stored = files(13);
    await storeImage("t1", jpeg(), "t1/f12.jpg");
    const [url, init] = fetched.mock.calls.at(-1)! as [string, RequestInit];
    expect([init.method, url]).toEqual(["DELETE", "https://abc.supabase.co/storage/v1/object/tournament-images"]);
    expect(JSON.parse(init.body as string)).toEqual({ prefixes: ["t1/f10.jpg", "t1/f11.jpg"] });
  });

  it("says it wasn't stored, without the key or what storage answered", async () => {
    fetched.mockResolvedValue(new Response("denied sb_secret_x", { status: 403 }));
    await expect(storeImage("t1", jpeg(), null)).rejects.toMatchObject({ message: "The image couldn’t be stored. Try again in a moment." });
  });

  it("stands even when old ones can't be deleted", async () => {
    fetched.mockImplementation(async (url: string) => (url.includes("/list/") ? new Response("", { status: 500 }) : Response.json({})));
    await expect(storeImage("t1", jpeg(), null)).resolves.toMatch(/^t1\//);
  });
});

describe("with no storage set up", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
  });
  it("offers no uploads, and does nothing when a tournament is deleted", async () => {
    expect(storesImages()).toBe(false);
    await expect(storeImage("t1", jpeg(), null)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await removeImages("t1");
    expect(fetched).not.toHaveBeenCalled();
  });
});

it("only takes a tournament's own files as its image", () => {
  const name = "0b4bb9a1-6a37-4d2a-9d0e-0a3a8a2f6f11.jpg";
  expect(isImageOf("t1", `t1/${name}`)).toBe(true);
  for (const path of [`t2/${name}`, `t1/../t2/${name}`, "t1/x.jpg", `https://evil.test/t1/${name}`]) expect(isImageOf("t1", path)).toBe(false);
  expect(imageUrl(null)).toBeNull();
});
