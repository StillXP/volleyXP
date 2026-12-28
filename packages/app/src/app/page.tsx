import type { Metadata } from "next";
import { headers } from "next/headers";
import { Home } from "../components/Home";
import { auth } from "../lib/auth";

export const metadata: Metadata = {
  title: "VolleyXP · Run volleyball tournaments with live brackets",
  description: "Set up pools and brackets, sign teams up, and keep scores updating for everyone watching.",
};

export default async function HomePage() {
  // Read here, so the page opens as it should be, with no change once the session loads.
  const session = await auth.api.getSession({ headers: await headers() });
  return <Home signedIn={session !== null} />;
}
