import { randomUUID } from "node:crypto";
import type { Prisma } from "../generated/prisma/client";
import { planPools } from "./poolPlan";

/**
 * Writes a stage's pools, the teams in them and every match. Teams come in seed order.
 * Run it inside a transaction so a failure leaves nothing behind.
 */
export async function writePools(tx: Prisma.TransactionClient, args: { stageId: string; teamIds: string[]; count: number; groupOf?: (teamId: string) => string | null }) {
  const pools = planPools(args.teamIds, args.count, args.groupOf).map((pool) => ({ ...pool, id: randomUUID() }));
  await tx.pool.createMany({ data: pools.map(({ id, name }) => ({ id, name, stageId: args.stageId })) });
  await tx.poolTeam.createMany({ data: pools.flatMap((p) => p.teamIds.map((teamId, i) => ({ poolId: p.id, teamId, seed: i + 1 }))) });
  await tx.match.createMany({
    data: pools.flatMap((p) => p.matches.map((m, i) => ({ ...m, stageId: args.stageId, poolId: p.id, bracketPosition: i }))),
  });
}
