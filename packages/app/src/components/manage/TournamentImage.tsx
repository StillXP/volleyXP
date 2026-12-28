"use client";

import { useRef, useState } from "react";
import { Button, Text } from "@squilp/react";
import { trpc } from "../../lib/trpc";
import { prepareImage } from "../../lib/tournamentImage";
import { useManaged } from "./ManageTournament";
import styles from "./manage.module.css";

/** The wide picture shown with the tournament's name. It saves as soon as one is chosen. */
export function TournamentImage() {
  const { tournament: t, save } = useManaged();
  const upload = trpc.tournament.uploadImage.useMutation();
  const setImage = trpc.tournament.setImage.useMutation();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  if (!t.storesImages) return null;

  const set = (imagePath: string | null) => setImage.mutateAsync({ id: t.id, imagePath });
  const choose = async (file: File | undefined) => {
    if (!file) return;
    const before = t.imagePath;
    setBusy(true);
    await save({
      what: "the image",
      save: async () => set((await upload.mutateAsync({ id: t.id, jpeg: await prepareImage(file) })).imagePath),
      undo: () => set(before),
    });
    setBusy(false);
  };
  const remove = () => {
    const before = t.imagePath;
    void save({ what: "the image", save: () => set(null), undo: () => set(before), said: "Image removed" });
  };
  return (
    <div className={styles.imageField} role="group" aria-labelledby="image-label">
      <div id="image-label"><Text variant="label-md">Image</Text></div>
      {t.image ? <img className={styles.image} src={t.image} alt="" /> : null}
      <Text variant="body-sm" color="muted">Shown with the tournament’s name. It’s cropped to twice as wide as tall.</Text>
      <div className={styles.imageActions}>
        <Button variant="secondary" loading={busy} onPress={() => input.current?.click()}>{t.image ? "Change image" : "Add an image"}</Button>
        {t.image ? <Button variant="tertiary" disabled={busy} onPress={remove}>Remove image</Button> : null}
      </div>
      {/* The button above opens it, so it isn't a second stop for the keyboard. */}
      <input
        ref={input}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp"
        aria-label="Image file"
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          // The same file can then be chosen again.
          e.target.value = "";
        }}
      />
    </div>
  );
}
