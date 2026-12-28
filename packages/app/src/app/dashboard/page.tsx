"use client";

import { useRouter } from "next/navigation";
import { Button, EmptyState, Heading, Spinner } from "@squilp/react";
import { Dashboard } from "../../components/dashboard/Dashboard";
import styles from "../../components/dashboard/Dashboard.module.css";
import { dashboardPollInterval } from "../../lib/dashboard";
import { withNext } from "../../lib/safeNext";
import { trpc } from "../../lib/trpc";
import { useDocumentTitle } from "../../lib/useDocumentTitle";

export default function DashboardPage() {
  useDocumentTitle("Your tournaments");
  const router = useRouter();
  const mine = trpc.tournament.getMine.useQuery(undefined, { refetchInterval: (query) => dashboardPollInterval(query.state.data) });
  const results = trpc.tournament.getMyResults.useQuery();
  if (mine.data && results.data) return <Dashboard mine={mine.data} results={results.data} />;

  const error = mine.error ?? results.error;
  const signedOut = error?.data?.code === "UNAUTHORIZED";
  const retry = () => {
    void mine.refetch();
    void results.refetch();
  };
  return (
    <div className={styles.page}>
      <Heading level={1} size="lg">Your tournaments</Heading>
      {error ? (
        <div role="alert">
          {signedOut ? (
            <EmptyState icon="date" title="Sign in to see your tournaments" action={<Button onPress={() => router.push(withNext("/sign-in", "/dashboard"))}>Sign in</Button>} />
          ) : (
            <EmptyState icon="date" title="Your tournaments couldn’t be loaded" description="Try again in a moment." action={<Button onPress={retry}>Try again</Button>} />
          )}
        </div>
      ) : (
        <Spinner label="Loading your tournaments" />
      )}
    </div>
  );
}
