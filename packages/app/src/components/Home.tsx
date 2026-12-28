"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { Button, Heading } from "@squilp/react";
import { HomeOpening } from "./HomeOpening";
import { HomeTournaments } from "./HomeTournaments";
import styles from "./Home.module.css";

/** The home page: what VolleyXP is, for someone who isn't signed in, then the tournaments. */
export function Home({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const list = useRef<HTMLDivElement>(null);
  const find = () => {
    // Focus goes along, so the next Tab is the first tournament.
    list.current?.focus({ preventScroll: true });
    list.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <div className={styles.page}>
      {signedIn ? (
        <div className={styles.title}>
          <Heading level={1} size="lg">Tournaments</Heading>
          <Button variant="secondary" onPress={() => router.push("/dashboard")}>Your tournaments</Button>
        </div>
      ) : (
        <HomeOpening onFind={find} />
      )}
      <div ref={list} role="group" aria-label="Tournaments" tabIndex={-1} className={styles.tournaments}>
        <HomeTournaments search={signedIn} />
      </div>
    </div>
  );
}
