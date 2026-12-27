import { ManageTournament } from "../../../../components/manage/ManageTournament";

export default async function ManageLayout({ params, children }: { params: Promise<{ id: string }>; children: React.ReactNode }) {
  const { id } = await params;
  return <ManageTournament id={id}>{children}</ManageTournament>;
}
