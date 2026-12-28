import { useRouter } from "next/navigation";
import { Heading, Link, Text } from "@squilp/react";
import styles from "../manage/manage.module.css";

/** What the public pages of a tournament or an event show while it loads, or when there isn't one. */
export function TournamentMessage({ loading, what = "tournament" }: { loading: boolean; what?: "tournament" | "event" }) {
  const router = useRouter();
  if (loading) return <div className={styles.message}><Text color="muted">{`Loading ${what}…`}</Text></div>;
  return (
    <div className={styles.message}>
      <Heading level={1} size="md">{`${what === "event" ? "Event" : "Tournament"} not found`}</Heading>
      <Text color="muted">It may have been deleted, or the link is wrong.</Text>
      <p><Link href="/" onPress={() => router.push("/")}>See all tournaments</Link></p>
    </div>
  );
}
