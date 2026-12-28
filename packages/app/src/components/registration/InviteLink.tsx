"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Text } from "@squilp/react";
import styles from "./registration.module.css";

interface Props {
  code: string;
  rotating: boolean;
  onRotate: () => void;
}

/** The captain's link for teammates, with a copy button and a way to replace it. */
export function InviteLink({ code, rotating, onRotate }: Props) {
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
    <div role="group" aria-label="Invite link" className={styles.tight}>
      <Text variant="label-md">Invite link</Text>
      <Text variant="body-sm" color="muted">Anyone with this link can join your team while there’s room.</Text>
      <div ref={link} className={styles.link}><Text variant="body-sm">{url}</Text></div>
      <div className={styles.row}>
        <Button size="sm" onPress={() => void copy()}>Copy link</Button>
        <Button variant="secondary" size="sm" onPress={onRotate} loading={rotating}>Get a new link</Button>
        {/* Always present, so screen readers hear the change when the text appears. */}
        <span role="status"><Text as="span" variant="body-sm" color="muted">{copied ? "Link copied" : ""}</Text></span>
      </div>
    </div>
  );
}
