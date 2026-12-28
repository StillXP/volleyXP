import { randomUUID } from "node:crypto";
import type { BracketTeam } from "@volleyxp/core";
import type { Prisma } from "../generated/prisma/client";
import { planBracket, type EliminationFormat, type SlotSource } from "./bracketPlan";

/** Writes every match of a bracket into a stage that already exists. */
export async function writeBracketMatches(
  tx: Prisma.TransactionClient,
  args: { stageId: string; teams: BracketTeam[]; format: EliminationFormat }
) {
  const plan = planBracket(args.teams, args.format);
  // Ids are chosen up front so matches can point at each other in a single write.
  const matchIds = new Map(plan.map((m) => [m.key, randomUUID()]));
  const teamId = (source: SlotSource) => (source.kind === "team" ? source.teamId : null);
  await tx.match.createMany({
    data: plan.map((m) => ({
      id: matchIds.get(m.key)!,
      stageId: args.stageId,
      bracketKey: m.key,
      bracketRound: m.bracketRound,
      bracketPosition: m.bracketPosition,
      team1Id: teamId(m.team1),
      team2Id: teamId(m.team2),
      nextWinnerMatchId: m.winnerTo ? matchIds.get(m.winnerTo.matchKey)! : null,
      nextWinnerSlot: m.winnerTo?.slot ?? null,
      nextLoserMatchId: m.loserTo ? matchIds.get(m.loserTo.matchKey)! : null,
      nextLoserSlot: m.loserTo?.slot ?? null,
    })),
  });
}
