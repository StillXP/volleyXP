"use client";

import { useRef, useState } from "react";
import { Button, ButtonGroup, Text } from "@squilp/react";
import { FormattedText, FormattedTextField } from "@volleyxp/react";
import { trpc } from "../lib/trpc";
import { section, heading } from "./PageShell";

// What a tournament's admins write about it, in Markdown (Squilp's 0150). Everyone
// sees it formatted; the owner can edit it here. After saving or cancelling, focus
// goes to the section's heading, so people hear where they are.
export function TournamentAbout({ tournamentId, description, isOwner }: { tournamentId: string; description: string | null; isOwner: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const utils = trpc.useUtils();
  const save = trpc.tournament.setDescription.useMutation({
    onSuccess: async () => {
      await utils.tournament.getById.invalidate({ id: tournamentId });
      close();
    },
  });

  function close() {
    setEditing(false);
    requestAnimationFrame(() => title.current?.focus());
  }

  if (!description && !isOwner) return null;

  return (
    <section style={section} aria-labelledby="about-heading">
      <h2 id="about-heading" ref={title} tabIndex={-1} style={heading}>
        About
      </h2>
      {editing ? (
        <>
          <FormattedTextField
            label="Description"
            value={draft}
            onValueChange={setDraft}
            error={save.error ? "The description wasn’t saved. Check your connection and try again." : undefined}
          />
          <ButtonGroup>
            <Button variant="secondary" onPress={close}>
              Cancel
            </Button>
            <Button loading={save.isPending} onPress={() => save.mutate({ id: tournamentId, description: draft })}>
              Save description
            </Button>
          </ButtonGroup>
        </>
      ) : (
        <>
          {description ? <FormattedText>{description}</FormattedText> : <Text color="muted">No description yet. Tell teams what to expect: the rules, parking and what to bring.</Text>}
          {isOwner ? (
            <ButtonGroup>
              <Button
                variant="secondary"
                iconStart="edit"
                onPress={() => {
                  setDraft(description ?? "");
                  save.reset();
                  setEditing(true);
                }}
              >
                {description ? "Edit description" : "Add a description"}
              </Button>
            </ButtonGroup>
          ) : null}
        </>
      )}
    </section>
  );
}
