import { ManageEvent } from "../../../../components/manage/ManageEvent";

export default async function ManageLayout({ params, children }: { params: Promise<{ id: string }>; children: React.ReactNode }) {
  const { id } = await params;
  return <ManageEvent id={id}>{children}</ManageEvent>;
}
