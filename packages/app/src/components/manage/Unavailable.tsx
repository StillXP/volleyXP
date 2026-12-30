"use client";

import { useRouter } from "next/navigation";
import { Heading, Link, Text } from "@squilp/react";
import styles from "./manage.module.css";

/** In place of an organizer's page that is loading or can't be opened. */
export function Unavailable({ what, code }: { what: "tournament" | "event"; code?: string }) {
  const router = useRouter();
  if (!code) return <div className={`${styles.message} ${styles.alone}`}><Text color="muted">{`Loading ${what}…`}</Text></div>;
  const signedOut = code === "UNAUTHORIZED";
  const missing = code === "NOT_FOUND";
  const to = signedOut ? "/sign-in" : "/dashboard";
  return (
    <div className={`${styles.message} ${styles.alone}`}>
      <Heading level={1} size="md">{signedOut ? `Sign in to manage this ${what}` : missing ? `${what === "event" ? "Event" : "Tournament"} not found` : `This ${what} couldn't be loaded`}</Heading>
      <Text color="muted">{signedOut ? "Only its organizer can open this page." : missing ? "It may have been deleted, or belong to someone else." : "Check your connection and try again."}</Text>
      <p><Link href={to} onPress={() => router.push(to)}>{signedOut ? "Sign in" : "Go to your tournaments"}</Link></p>
    </div>
  );
}
