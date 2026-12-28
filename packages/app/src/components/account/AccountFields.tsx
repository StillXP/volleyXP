"use client";

import { useEffect, useRef, useState } from "react";
import { Link, Text, TextField } from "@squilp/react";
import { authClient } from "../../lib/auth-client";
import styles from "./account.module.css";

const blank = { firstName: "", lastName: "", email: "", password: "" };
const PASSWORD_MIN = 8;

/** Making an account, or signing in to one: on its own page, or as the last step of something else. */
export function useAccount(creating = true) {
  const [joining, setJoining] = useState(creating);
  const [value, setValue] = useState(blank);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string>();

  const firstName = value.firstName.trim();
  const lastName = value.lastName.trim();
  const email = value.email.trim();
  const { password } = value;
  const problems = {
    firstName: joining && !firstName ? "Enter your first name." : undefined,
    lastName: joining && !lastName ? "Enter your last name." : undefined,
    email: !email ? "Enter your email." : undefined,
    password: !password ? (joining ? "Choose a password." : "Enter your password.") : joining && password.length < PASSWORD_MIN ? `Use at least ${PASSWORD_MIN} characters.` : undefined,
  };

  const again = () => {
    setChecked(false);
    setError(undefined);
  };
  return {
    joining,
    value,
    error,
    errors: checked ? problems : ({} as Partial<typeof problems>),
    set: (change: Partial<typeof blank>) => setValue((old) => ({ ...old, ...change })),
    /** From making one to signing in, or back. What was entered stays. */
    swap: () => {
      setJoining(!joining);
      again();
    },
    /** Clears what was said about the last try. */
    again,
    /** Clears everything, the password too. */
    reset: () => {
      setJoining(creating);
      setValue(blank);
      again();
    },
    /** True once the person is signed in. Otherwise the fields say why not. */
    enter: async (): Promise<boolean> => {
      setChecked(true);
      setError(undefined);
      if (Object.values(problems).some(Boolean)) return false;
      try {
        const result = joining ? await authClient.signUp.email({ email, password, name: `${firstName} ${lastName}`, firstName, lastName }) : await authClient.signIn.email({ email, password });
        if (!result.error) return true;
        throw new Error(result.error.message);
      } catch (reason) {
        setError((reason instanceof Error && reason.message) || (joining ? "The account couldn’t be created. Try again." : "You couldn’t be signed in. Try again."));
        return false;
      }
    },
  };
}

interface Props {
  account: ReturnType<typeof useAccount>;
  busy: boolean;
  /** Where the other of the two is, when it has a page of its own. Without it, the fields change in place. */
  other?: { href: string; onPress: () => void };
}

/** The fields for it. In a dialog they take the focus when they appear and when they change. */
export function AccountFields({ account, busy, other }: Props) {
  const { joining, value, errors, set, error } = account;
  const root = useRef<HTMLDivElement>(null);
  const inPlace = !other;
  useEffect(() => {
    if (inPlace) root.current?.querySelector("input")?.focus();
  }, [joining, inPlace]);
  const kind = joining ? "new" : "current";
  return (
    <div ref={root} className={styles.fields}>
      {joining ? (
        <div className={styles.pair}>
          <TextField label="First name" required autoComplete="given-name" value={value.firstName} onValueChange={(firstName) => set({ firstName })} error={errors.firstName} />
          <TextField label="Last name" required autoComplete="family-name" value={value.lastName} onValueChange={(lastName) => set({ lastName })} error={errors.lastName} />
        </div>
      ) : null}
      <TextField key={`${kind}-email`} label="Email" type="email" required autoComplete="email" value={value.email} onValueChange={(email) => set({ email })} error={errors.email} />
      <TextField
        key={`${kind}-password`}
        label="Password"
        type="password"
        required
        autoComplete={joining ? "new-password" : "current-password"}
        description={joining ? `At least ${PASSWORD_MIN} characters.` : undefined}
        value={value.password}
        onValueChange={(password) => set({ password })}
        error={errors.password}
      />
      <Text variant="body-sm" color="muted">
        {joining ? "Already have an account? " : "New to VolleyXP? "}
        {/* In a dialog it changes here, not on the page it links to, so what was entered stays. */}
        <Link href={other?.href ?? (joining ? "/sign-in" : "/sign-up")} onPress={() => { if (!busy) (other?.onPress ?? account.swap)(); }}>{joining ? "Sign in" : "Create an account"}</Link>
      </Text>
      {error ? <Text color="danger"><span role="alert">{error}</span></Text> : null}
    </div>
  );
}
