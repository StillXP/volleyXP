"use client";

import { useEffect, useState } from "react";
import { Text } from "@squilp/react";
import { clocksDiffer, ownTimeZone, zoneName } from "../../lib/venueTime";

/** Says whose clock the times are on, to someone whose own shows another time. */
export function VenueTimes({ zone }: { zone: string | null }) {
  // The server can't know the reader's clock, so this waits for the browser.
  const [differs, setDiffers] = useState(false);
  useEffect(() => setDiffers(zone !== null && clocksDiffer(zone, ownTimeZone())), [zone]);
  return differs ? <Text color="muted" variant="body-sm">{`Times are the venue’s, in ${zoneName(zone!)}.`}</Text> : null;
}
