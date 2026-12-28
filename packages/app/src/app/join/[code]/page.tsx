"use client";

import { useParams } from "next/navigation";
import { JoinTeam } from "../../../components/registration/JoinTeam";

export default function JoinPage() {
  const { code } = useParams<{ code: string }>();
  return <JoinTeam code={code} />;
}
