/** The address as it will be saved, with https:// when it was left out, or null if it isn't a web address. */
export function streamLink(typed: string): string | null {
  const text = typed.trim();
  if (!text) return null;
  const full = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(full);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".") ? full : null;
  } catch {
    return null;
  }
}
