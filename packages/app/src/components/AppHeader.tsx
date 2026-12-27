"use client";

import { usePathname, useRouter } from "next/navigation";
import { SiteHeader } from "@volleyxp/react";
import { authClient } from "../lib/auth-client";
import styles from "./AppHeader.module.css";

// Only pages that exist (0158). Leagues and Live join when they are built.
const places = [{ key: "tournaments", label: "Tournaments", href: "/" }];
const inTournaments = (pathname: string) => pathname === "/" || ["/tournament", "/event", "/dashboard", "/preview"].some((p) => pathname.startsWith(p));

/** The site's header, with who is signed in and the app's own routing. */
export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  return (
    <div className={styles.header} data-app-header>
      <SiteHeader
        places={places}
        value={inTournaments(pathname) ? "tournaments" : undefined}
        account={session ? { name: session.user.name, href: "/dashboard" } : undefined}
        accountLoading={isPending}
        signInHref="/sign-in"
        onNavigate={(href) => router.push(href)}
      />
    </div>
  );
}
