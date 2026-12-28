"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Sheet, SideNavigation, TopAppBar, type SideNavigationItem } from "@squilp/react";
import { authClient } from "../../lib/auth-client";
import { withNext } from "../../lib/safeNext";
import styles from "./TournamentFrame.module.css";

interface Props {
  tournament: { id: string; name: string; owner: { name: string }; events: { id: string; name: string }[] };
  /** The page showing. */
  value: "home" | "matches";
  children: React.ReactNode;
}

/**
 * The frame around a tournament's public pages: a sidebar of its places on a wide screen,
 * or a Top app bar whose menu opens them from the side on a phone (Squilp's 0157, 0158).
 */
export function TournamentFrame({ tournament: t, value, children }: Props) {
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const go = (href: string) => () => {
    setMenuOpen(false);
    router.push(href);
  };
  const place = (key: string, label: string, href: string) => ({ key, label, href, onPress: go(href) });
  const home = `/tournament/${t.id}`;
  // What a phone's Top app bar says, where its back button goes, and where signing in returns to.
  const here = { home: { title: t.name, back: "/", path: home }, matches: { title: "Matches", back: home, path: `${home}/matches` } }[value];
  // Teams joins when it is built.
  const items: SideNavigationItem[] = [
    { ...place("home", "Tournament Home", home), icon: "favorite" },
    ...(t.events.length > 0 ? [{ key: "events", label: "Events", icon: "date" as const, items: t.events.map((e) => place(e.id, e.name, `/event/${e.id}`)) }] : []),
    { ...place("matches", "Matches", `${home}/matches`), icon: "time" },
  ];
  return (
    <div className={styles.frame} data-manage-frame>
      <div className={styles.phoneBar}>
        <TopAppBar title={here.title} onBack={() => router.push(here.back)} actions={[{ key: "menu", icon: "menu", label: "Open the menu", onPress: () => setMenuOpen(true) }]} />
        <Sheet
          title={t.name}
          description={t.owner.name}
          side="start"
          open={menuOpen}
          onOpenChange={setMenuOpen}
          actions={
            isPending ? undefined : session ? (
              <Button variant="secondary" onPress={go("/dashboard")}>Your tournaments</Button>
            ) : (
              <Button variant="secondary" onPress={go(withNext("/sign-in", here.path))}>Sign in</Button>
            )
          }
        >
          <SideNavigation label="Tournament" items={items} value={value} />
        </Sheet>
      </div>
      <div className={styles.sidebar}>
        <SideNavigation label="Tournament" header={{ title: t.name, description: t.owner.name }} items={items} value={value} />
      </div>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
