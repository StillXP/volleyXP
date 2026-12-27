import { TRPCError } from "@trpc/server";
import type { Prisma } from "../generated/prisma/client";
import { moveToSeed } from "../lib/seedOrder";
import { conflict, countedTeams, lockEvent, notFound, promoteWaitlist } from "./registration";
import { seedTeams, writeSeeds } from "./seeding";

type Tx = Prisma.TransactionClient;

/**
 * Refuses once any stage has been filled. Its matches were made from the format, the teams
 * and their seeds, so changing those would leave the matches wrong. Clearing the stages
 * unlocks them, which is allowed until a match starts.
 */
export async function assertNothingFilled(tx: Tx, eventId: string, what: string) {
  const filled = await tx.stage.findFirst({
    where: { eventId, OR: [{ matches: { some: {} } }, { pools: { some: {} } }] },
    orderBy: { order: "asc" },
    select: { name: true },
  });
  if (filled) throw conflict(`${filled.name} already has its matches, so ${what} can't change`);
}

/** Adds a team without players, whether or not registration is open. A full event puts it on the waitlist. */
export async function addTeam(tx: Tx, input: { eventId: string; name: string; seed?: number }) {
  const event = await lockEvent(tx, input.eventId);
  await assertNothingFilled(tx, input.eventId, "its teams");
  const full = event.entryCap !== null && (await countedTeams(tx, input.eventId)) >= event.entryCap;
  return tx.team.create({
    data: { ...input, status: full ? "WAITLISTED" : "REGISTERED" },
    include: { members: { include: { user: { select: { id: true, name: true } } } } },
    omit: { inviteCode: true },
  });
}

/**
 * Takes teams out of an event, and moves waiting teams up into the places they leave. The
 * teams that stay keep their order, and those moving up are seeded last.
 */
export async function removeTeams(tx: Tx, eventId: string, teamIds: string[]) {
  const event = await lockEvent(tx, eventId);
  await assertNothingFilled(tx, eventId, "its teams");
  const ids = [...new Set(teamIds)];
  const { count } = await tx.team.deleteMany({ where: { id: { in: ids }, eventId } });
  // All or nothing, so a stale list can't remove half of what was picked.
  if (count !== ids.length) throw notFound("Team not found");
  await seedTeams(tx, eventId);
  const promoted = await promoteWaitlist(tx, eventId, event.entryCap);
  if (promoted.length > 0) await seedTeams(tx, eventId);
  return { promoted };
}

/** Gives one team a seed, shifting the teams between by one. */
export async function moveSeed(tx: Tx, input: { eventId: string; teamId: string; seed: number }) {
  await lockEvent(tx, input.eventId);
  await assertNothingFilled(tx, input.eventId, "its seeds");
  const ids = (await seedTeams(tx, input.eventId)).map((t) => t.id);
  if (!ids.includes(input.teamId)) throw conflict("Only teams that are in the event have a seed");
  if (input.seed > ids.length) throw new TRPCError({ code: "BAD_REQUEST", message: `Enter a seed from 1 to ${ids.length}` });
  await writeSeeds(tx, moveToSeed(ids, input.teamId, input.seed));
}
