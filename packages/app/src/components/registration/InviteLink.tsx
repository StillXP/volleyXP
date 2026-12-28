"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Text } from "@squilp/react";
import styles from "./registration.module.css";

/** The captain's link for teammates, ready to copy. */
export function InviteLink({ code }: { code: string }) {
  // The full address needs the browser's origin, which the server doesn't have.
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const url = `${origin}/join/${code}`;

  const [copied, setCopied] = useState(false);
  const link = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // No clipboard access: select the link so it can be copied by hand.
      if (link.current) window.getSelection()?.selectAllChildren(link.current);
    }
  };

  return (
    <div role="group" aria-label="Invite link" className={styles.invite}>
      <div>
        <Text variant="label-md">Invite your teammates</Text>
        <Text variant="body-sm" color="muted">Anyone with this link can join while there’s room.</Text>
      </div>
      <div ref={link} className={styles.link}><Text variant="body-sm">{url.replace(/^https?:\/\//, "")}</Text></div>
      <Button onPress={() => void copy()}>{copied ? "Link copied" : "Copy link"}</Button>
      {/* Always present, so screen readers hear the change when the text appears. */}
      <span role="status" className={styles.spoken}>{copied ? "Link copied" : ""}</span>
    </div>
  );
}
