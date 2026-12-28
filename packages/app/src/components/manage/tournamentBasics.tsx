"use client";

import { DatePicker, TextField } from "@squilp/react";
import styles from "./manage.module.css";

/** What a tournament starts with. Days are written as YYYY-MM-DD, or empty. */
export interface TournamentBasics {
  name: string;
  first: string;
  last: string;
}

export const blankBasics: TournamentBasics = { name: "", first: "", last: "" };

/** What stops these from being saved, by field. Some of it only shows once someone tries to go on. */
export function basicsErrors({ name, first, last }: TournamentBasics, checked: boolean) {
  return {
    name: checked && !name.trim() ? "Enter a name." : undefined,
    last: first && last && last < first ? "Choose a day on or after the first day." : checked && last && !first ? "Choose the first day too." : undefined,
  };
}

export const basicsReady = (basics: TournamentBasics) => Object.values(basicsErrors(basics, true)).every((error) => !error);

/** The same, as tournament.create takes it. One day alone is both the first and the last. */
export const basicsInput = ({ name, first, last }: TournamentBasics) => ({ name: name.trim(), ...(first && { startDate: first, endDate: last || first }) });

/** The fields for them. */
export function TournamentBasicsFields({ value, onChange, checked }: { value: TournamentBasics; onChange: (change: Partial<TournamentBasics>) => void; checked: boolean }) {
  const errors = basicsErrors(value, checked);
  return (
    <>
      <TextField label="Name" required value={value.name} onValueChange={(name) => onChange({ name })} error={errors.name} />
      <div className={styles.pair}>
        <DatePicker label="First day" value={value.first} onValueChange={(first) => onChange({ first })} />
        <DatePicker label="Last day" value={value.last} onValueChange={(last) => onChange({ last })} error={errors.last} />
      </div>
    </>
  );
}
