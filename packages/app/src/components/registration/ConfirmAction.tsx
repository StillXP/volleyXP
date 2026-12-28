"use client";

import { useState } from "react";
import { Button, Text } from "@squilp/react";
import styles from "./registration.module.css";

interface Props {
  /** The button that starts the action, for example "Withdraw team". */
  label: string;
  /** The question asked before anything happens. */
  prompt: string;
  confirmLabel: string;
  pending: boolean;
  onConfirm: () => void;
}

/** An action that affects other people: asks first, and Cancel puts things back. */
export function ConfirmAction({ label, prompt, confirmLabel, pending, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <div><Button variant="secondary" size="sm" onPress={() => setAsking(true)}>{label}</Button></div>;
  return (
    <div role="group" aria-label={`Confirm: ${label}`} className={styles.tight}>
      <Text variant="body-sm">{prompt}</Text>
      <div className={styles.row}>
        <Button variant="danger" size="sm" onPress={onConfirm} loading={pending}>{confirmLabel}</Button>
        <Button variant="secondary" size="sm" onPress={() => setAsking(false)}>Cancel</Button>
      </div>
    </div>
  );
}
