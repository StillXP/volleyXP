"use client";

import { useEffect, useState } from "react";
import { Button, Text } from "@squilp/react";
import styles from "./TournamentHome.module.css";

/** Opens the device's share menu, or copies the page's address where there is none. */
export function ShareButton({ title, label }: { title: string; label: string }) {
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setSaid(""), 4000);
    return () => clearTimeout(timer);
  }, [said]);
  const share = async () => {
    const url = window.location.href;
    if (navigator.share) return navigator.share({ url, title }).catch(() => {}); // closed without sharing
    try {
      await navigator.clipboard.writeText(url);
      setSaid("Link copied");
    } catch {
      setSaid("Couldn’t copy the link. Copy it from the address bar.");
    }
  };
  return (
    <div className={styles.share}>
      <Button variant="secondary" size="sm" iconStart="share" onPress={() => void share()}>{label}</Button>
      <span role="status"><Text variant="body-sm" color="muted">{said}</Text></span>
    </div>
  );
}
