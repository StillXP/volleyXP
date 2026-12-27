import type { Metadata } from "next";
import { SampleEventPreview } from "../../components/SampleEventPreview";

export const metadata: Metadata = {
  title: "Event editor preview · VolleyXP",
  description: "A sample event that shows the new event editor as it is built.",
  // Unfinished work, so search engines should skip it.
  robots: { index: false },
};

export default function PreviewPage() {
  return <SampleEventPreview />;
}
