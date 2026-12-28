"use client";

import { useRouter } from "next/navigation";
import { Button, Heading, Text } from "@squilp/react";
import { HomeTournaments } from "./HomeTournaments";
import styles from "./Home.module.css";

/** The home page: what VolleyXP is, for someone who isn't signed in, then the tournaments. */
export function Home({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  return (
    <div className={styles.page}>
      {signedIn ? (
        <div className={styles.title}>
          <Heading level={1} size="lg">Tournaments</Heading>
          <Button variant="secondary" onPress={() => router.push("/dashboard")}>Your tournaments</Button>
        </div>
      ) : (
        <div className={styles.intro}>
          <Heading level={1} size="display">Run volleyball tournaments with live brackets</Heading>
          <Text variant="body-lg" color="muted">Set up pools and brackets, sign teams up, and keep scores updating for everyone watching.</Text>
          <div><Button size="lg" onPress={() => router.push("/sign-up")}>Create account</Button></div>
        </div>
      )}
      <HomeTournaments />
    </div>
  );
}
