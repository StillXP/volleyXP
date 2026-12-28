"use client";

import { useState } from "react";
import { Button, Dialog } from "@squilp/react";
import { AccountFields, useAccount } from "./AccountFields";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Why an account is needed, for someone making one and for someone signing in. */
  why: { create: string; signIn: string };
  /** What the main button does once there is an account. */
  action: { create: string; signIn: string };
  /** Finishes what the person started, now that they are signed in. It says itself what went wrong. */
  onSignedIn: () => Promise<void>;
}

/** Asks for an account at the end of something, such as joining a team, without leaving the page. */
export function AccountDialog({ open, onOpenChange, title, why, action, onSignedIn }: Props) {
  const account = useAccount();
  const [busy, setBusy] = useState(false);
  const which = account.joining ? "create" : "signIn";
  const close = () => {
    onOpenChange(false);
    account.reset();
  };
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (!(await account.enter())) return;
      await onSignedIn();
      close();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      title={title}
      description={why[which]}
      open={open}
      onOpenChange={(opening) => { if (opening) onOpenChange(true); else if (!busy) close(); }}
      actions={
        <>
          <Button variant="secondary" disabled={busy} onPress={close}>Cancel</Button>
          <Button loading={busy} onPress={() => void submit()}>{action[which]}</Button>
        </>
      }
    >
      <form aria-label={title} noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {open ? <AccountFields account={account} busy={busy} /> : null}
        {/* Enter in a field goes on, as the button below does. */}
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
