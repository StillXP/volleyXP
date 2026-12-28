"use client";

import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { SiteHeader } from "@volleyxp/react";
import { authClient } from "../lib/auth-client";
import { setColorMode, useColorMode } from "../lib/colorMode";
import styles from "./AppHeader.module.css";

// Only pages that exist (0158). Leagues and Live join when they are built.
const places = [{ key: "tournaments", label: "Tournaments", href: "/" }];
const inTournaments = (pathname: string) => pathname === "/" || ["/tournament", "/event", "/dashboard"].some((p) => pathname.startsWith(p));

/** The site's header, with who is signed in and the app's own routing. */
export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const queries = useQueryClient();
  const mode = useColorMode();
  const { data: session, isPending } = authClient.useSession();
  const other = mode === "dark" ? "light" : "dark";
  const signOut = async () => {
    await authClient.signOut();
    // Whoever signs in next on this device must not see what was loaded for this person.
    queries.clear();
    router.push("/");
    router.refresh();
  };
  return (
    <div className={styles.header} data-app-header>
      <SiteHeader
        places={places}
        value={inTournaments(pathname) ? "tournaments" : undefined}
        account={
          session
            ? {
                name: session.user.name,
                items: [
                  { key: "tournaments", label: "Your tournaments", href: "/dashboard" },
                  { key: "mode", label: `Use ${other} mode`, onPress: () => setColorMode(other) },
                  { key: "sign-out", label: "Sign out", onPress: () => void signOut() },
                ],
              }
            : undefined
        }
        accountLoading={isPending}
        signInHref="/sign-in"
        onNavigate={(href) => router.push(href)}
      />
    </div>
  );
}
