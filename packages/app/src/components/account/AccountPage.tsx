"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Card, Heading } from "@squilp/react";
import { safeNext, withNext } from "../../lib/safeNext";
import { useDocumentTitle } from "../../lib/useDocumentTitle";
import join from "../registration/JoinTeam.module.css";
import { AccountFields, useAccount } from "./AccountFields";
import styles from "./account.module.css";

/** The sign-in page, or the one for making an account. */
export function AccountPage({ creating = false }: { creating?: boolean }) {
  // Reading the query string needs a Suspense boundary for a production build.
  return (
    <Suspense fallback={null}>
      <AccountForm creating={creating} />
    </Suspense>
  );
}

function AccountForm({ creating }: { creating: boolean }) {
  const title = creating ? "Create an account" : "Sign in";
  useDocumentTitle(title);
  const router = useRouter();
  // Where to go afterwards: the page that sent the person here, if it is on this site.
  const requested = useSearchParams().get("next");
  const next = safeNext(requested);
  const other = creating ? "/sign-in" : "/sign-up";
  const otherHref = requested ? withNext(other, next) : other;
  const account = useAccount(creating);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    const signedIn = await account.enter();
    setBusy(false);
    if (!signedIn) return;
    router.push(next);
    router.refresh();
  };

  return (
    <div className={join.page}>
      <div className={join.card}>
        <Card>
          <div className={styles.fields}>
            <Heading level={1} size="lg">{title}</Heading>
            <form aria-label={title} className={styles.fields} noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
              <AccountFields account={account} busy={busy} other={{ href: otherHref, onPress: () => router.push(otherHref) }} />
              <div className={join.actions}><Button type="submit" size="lg" loading={busy}>{creating ? "Create account" : "Sign in"}</Button></div>
            </form>
          </div>
        </Card>
      </div>
    </div>
  );
}
