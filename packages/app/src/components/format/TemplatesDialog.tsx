"use client";

import { useRef, useState } from "react";
import { Button, Dialog, Divider, IconButton, Text, TextField } from "@squilp/react";
import textStyles from "@squilp/tokens/text-styles.module.css";
import { templateSummary } from "../../lib/eventSummary";
import { maxTemplateName, templateNamed, type SavedTemplate } from "../../lib/formatTemplates";
import styles from "./templates.module.css";

interface Props {
  /** The name to offer for a new template. */
  eventName: string;
  /** Whether the event has stages to save, or to replace. */
  hasStages: boolean;
  /** Once matches are made the format can be saved, but not replaced. */
  locked: boolean;
  /** Undefined until they are loaded. */
  templates: SavedTemplate[] | undefined;
  /** They couldn't be loaded. */
  failed?: boolean;
  /** Off until it's known how many teams a template has to leave room for. */
  canApply?: boolean;
  /** Both resolve to whether it was saved. */
  onSave: (name: string) => Promise<boolean>;
  onDelete: (template: SavedTemplate) => Promise<boolean>;
  onApply: (template: SavedTemplate) => void;
}

/** Saves an event's format to use again, and lists the ones already saved to apply or delete. */
export function TemplatesDialog({ open, onOpenChange, ...props }: Props & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog
      title="Format templates"
      description="A template keeps the stages, match formats, days, team limit and players per team. Teams and prizes stay with the event."
      open={open}
      onOpenChange={onOpenChange}
      actions={<Button variant="secondary" onPress={() => onOpenChange(false)}>Done</Button>}
    >
      {/* Drawn again each time it opens, so it starts with the event's name. */}
      {open ? <Templates {...props} onApply={(t) => { onOpenChange(false); props.onApply(t); focusTemplatesButton(); }} /> : null}
    </Dialog>
  );
}

/** The dialog gives focus back to the button that opened it, which is gone if that was in an empty format. */
const focusTemplatesButton = () =>
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>("[data-templates] button")?.focus({ preventScroll: true });
  }));

function Templates({ eventName, hasStages, locked, templates, failed, canApply = true, onSave, onDelete, onApply }: Props) {
  const [name, setName] = useState(eventName.slice(0, maxTemplateName));
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>({ text: "" });
  const body = useRef<HTMLDivElement>(null);

  const list = templates ?? [];
  const same = templateNamed(list, name);
  const error = !name.trim() ? "Enter a name for the template." : name.trim().length > maxTemplateName ? `Use ${maxTemplateName} characters or fewer.` : undefined;
  const failure = { text: "That didn’t work. Check your connection and try again.", error: true };

  const submit = async () => {
    setChecked(true);
    if (error || busy || !templates) return;
    const said = same ? `${name.trim()} replaced.` : `${name.trim()} saved. You can pick it when you create an event.`;
    setBusy(true);
    setMessage({ text: "" });
    const saved = await onSave(name.trim());
    setBusy(false);
    setMessage(saved ? { text: said } : failure);
  };
  const drop = async (template: SavedTemplate) => {
    if (busy) return;
    const at = list.indexOf(template);
    setBusy(true);
    setMessage({ text: "" });
    const deleted = await onDelete(template);
    setBusy(false);
    setMessage(deleted ? { text: `${template.name} deleted. Undo on the page brings it back.` } : failure);
    if (!deleted) return;
    // Its button is gone, so focus goes to the next one, or to the heading after the last.
    requestAnimationFrame(() => {
      const left = body.current?.querySelectorAll<HTMLElement>("[data-drop] button") ?? [];
      (left[Math.min(at, left.length - 1)] ?? body.current?.querySelector<HTMLElement>("h3"))?.focus();
    });
  };

  const hint = failed ? "Your templates couldn’t be loaded. Check your connection and try again."
    : !templates ? "Loading your templates…"
    : list.length === 0 ? "None yet."
    : locked ? "Matches have started, so this event’s format can’t change."
    : hasStages ? "Applying one replaces this event’s stages."
    : "Apply one to start with its stages.";
  return (
    <div ref={body} className={styles.body}>
      {hasStages ? (
        <form className={styles.save} noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <TextField label="Save this format as" value={name} onValueChange={(next) => { setName(next); setChecked(false); setMessage({ text: "" }); }}
            description={same && !message.text ? `You already have “${same.name}”. Saving replaces it.` : undefined} error={checked ? error : undefined} />
          <div className={`${styles.go} ${textStyles["label-md"]}`}><Button type="submit" loading={busy} disabled={!templates}>{same ? "Replace" : "Save"}</Button></div>
        </form>
      ) : <Text color="muted">Add a stage first, then you can save this format as a template.</Text>}
      <div role="status" className={message.text ? undefined : styles.quiet}>
        {message.text ? <Text color={message.error ? "danger" : "muted"} variant="body-sm">{message.text}</Text> : null}
      </div>
      <Divider />
      <div>
        <h3 tabIndex={-1} className={`${styles.title} ${textStyles["label-lg"]}`}>Your templates</h3>
        <Text color={failed ? "danger" : "muted"} variant="body-sm">{hint}</Text>
      </div>
      {list.length > 0 ? (
        <ul className={styles.list}>
          {list.map((t) => (
            <li key={t.id}>
              {/* Every template has an Apply, so each is a group with the template's name. */}
              <div role="group" aria-label={t.name} className={styles.template}>
                <div className={styles.about}>
                  <p className={textStyles["label-md"]}>{t.name}</p>
                  <Text color="muted" variant="body-sm">{templateSummary(t)}</Text>
                </div>
                {locked ? null : <Button variant="secondary" disabled={!canApply || busy} onPress={() => onApply(t)}>Apply</Button>}
                <span data-drop><IconButton icon="remove" label={`Delete ${t.name}`} onPress={() => void drop(t)} /></span>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
