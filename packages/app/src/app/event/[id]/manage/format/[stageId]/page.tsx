import { EventStage } from "../../../../../../components/manage/EventStage";

export default async function StagePage({ params }: { params: Promise<{ stageId: string }> }) {
  const { stageId } = await params;
  return <EventStage key={stageId} stageId={stageId} />;
}
