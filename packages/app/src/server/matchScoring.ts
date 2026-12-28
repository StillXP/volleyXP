import { TRPCError } from "@trpc/server";
import type { Prisma } from "../generated/prisma/client";
import { gameWinner, matchOutcome, targetFor, type ScoringRules, type Side } from "../lib/matchRules";
import { decidedText, judgeSets, type SetScore } from "../lib/scoreSheet";
import { assertNotMovedOn } from "./stageFill";
import { bracketPlace, readMatchFormat, rulesFor } from "../lib/matchFormat";

type Tx = Prisma.TransactionClient;

const badRequest = (message: string) => new TRPCError({ code: "BAD_REQUEST", message });
const conflict = (message: string) => new TRPCError({ code: "CONFLICT", message });

const SCORING_SELECT = {
  id: true,
  stageId: true,
  bracketKey: true,
  status: true,
  team1Id: true,
  team2Id: true,
  winnerId: true,
  actualStartTime: true,
  nextWinnerMatchId: true,
  nextWinnerSlot: true,
  nextLoserMatchId: true,
  nextLoserSlot: true,
  games: {
    orderBy: { gameNumber: "asc" },
    select: { gameNumber: true, team1Score: true, team2Score: true, winnerId: true, completedAt: true },
  },
  stage: { select: { matchFormat: true, event: { select: { bestOf: true, pointsToWin: true, pointsToWinLastGame: true } } } },
} satisfies Prisma.MatchSelect;

type ScoringMatch = Prisma.MatchGetPayload<{ select: typeof SCORING_SELECT }>;

/**
 * Loads a match for scoring and holds its row lock until the transaction ends, so two
 * scorekeepers recording at once take turns instead of both acting on stale state.
 */
async function lockAndLoad(tx: Tx, matchId: string): Promise<ScoringMatch> {
  await tx.$queryRaw`SELECT id FROM "Match" WHERE id = ${matchId} FOR UPDATE`;
  return tx.match.findUniqueOrThrow({ where: { id: matchId }, select: SCORING_SELECT });
}

/** The match's rules, from its stage's format for its side and round of the bracket. */
async function loadRules(tx: Tx, match: ScoringMatch): Promise<ScoringRules> {
  const format = readMatchFormat(match.stage.matchFormat);
  // Rounds count from the end, which takes the whole bracket to work out.
  const stage = format?.rounds?.length && match.bracketKey
    ? await tx.match.findMany({ where: { stageId: match.stageId, bracketKey: { not: null } }, select: { bracketKey: true } })
    : [];
  return rulesFor(format, match.stage.event, bracketPlace(match.bracketKey, stage.map((m) => m.bracketKey)));
}

const slotField = (slot: number | null) => (slot === 2 ? "team2Id" : "team1Id");

/** Puts the winner and loser into the matches they feed, on the side the bracket planned. */
async function advance(tx: Tx, match: ScoringMatch, winnerId: string, loserId: string) {
  if (match.nextWinnerMatchId) {
    await tx.match.update({ where: { id: match.nextWinnerMatchId }, data: { [slotField(match.nextWinnerSlot)]: winnerId } });
  }
  if (match.nextLoserMatchId) {
    await tx.match.update({ where: { id: match.nextLoserMatchId }, data: { [slotField(match.nextLoserSlot)]: loserId } });
  }
}

/** Takes a result back out of the matches it fed. */
async function retract(tx: Tx, match: ScoringMatch) {
  if (match.nextWinnerMatchId) {
    await tx.match.update({ where: { id: match.nextWinnerMatchId }, data: { [slotField(match.nextWinnerSlot)]: null } });
  }
  if (match.nextLoserMatchId) {
    await tx.match.update({ where: { id: match.nextLoserMatchId }, data: { [slotField(match.nextLoserSlot)]: null } });
  }
}

/** A result can only be changed while nothing downstream has been played on the strength of it. */
async function assertDownstreamNotStarted(tx: Tx, match: ScoringMatch) {
  const ids = [match.nextWinnerMatchId, match.nextLoserMatchId].filter((id): id is string => !!id);
  if (ids.length === 0) return;
  const started = await tx.match.count({
    where: { id: { in: ids }, OR: [{ status: { not: "SCHEDULED" } }, { games: { some: {} } }] },
  });
  if (started > 0) throw conflict("A match that depends on this result has already started, so it can't be changed");
}

const winnerTeam = (match: ScoringMatch, side: Side) => (side === 1 ? match.team1Id! : match.team2Id!);
const loserTeam = (match: ScoringMatch, side: Side) => (side === 1 ? match.team2Id! : match.team1Id!);

function requireTeams(match: ScoringMatch) {
  if (!match.team1Id || !match.team2Id) throw badRequest("Both teams must be set before scoring this match");
  if (match.status === "CANCELLED") throw conflict("This match was cancelled");
}

/**
 * Records a game's score, which may be a game still being played. When the score
 * finishes the game and that gives a team enough games, the match completes and the
 * winner and loser move on. A two-game match also completes at 1-1, with no winner. Editing the latest game, or one that keeps its winner,
 * corrects an earlier mistake, as long as nothing downstream has started.
 */
export async function recordGameScore(tx: Tx, input: { matchId: string; gameNumber: number; team1Score: number; team2Score: number }) {
  const match = await lockAndLoad(tx, input.matchId);
  requireTeams(match);
  if (match.status === "COMPLETED") await assertNotMovedOn(tx, match.stageId);
  const rules = await loadRules(tx, match);
  const { gameNumber, team1Score, team2Score } = input;

  if (gameNumber > rules.bestOf) throw badRequest(rules.bestOf === 2 ? "This match is 2 games" : `This match is a best of ${rules.bestOf}`);

  const before = matchOutcome(match.games, rules);
  if (match.status === "COMPLETED" && !before.winner && !before.drawn) {
    throw conflict("This match was completed by forfeit. Reopen it to record games.");
  }

  const last = match.games.at(-1);
  const lastNumber = last?.gameNumber ?? 0;
  const existing = match.games.find((g) => g.gameNumber === gameNumber);
  const target = targetFor(gameNumber, rules);
  const newSide = gameWinner(team1Score, team2Score, target);

  if (!existing) {
    if (before.winner) throw conflict("This match has already been decided");
    if (gameNumber !== lastNumber + 1) throw badRequest(`Record game ${lastNumber + 1} next`);
    if (last && !gameWinner(last.team1Score, last.team2Score, targetFor(last.gameNumber, rules))) {
      throw badRequest(`Finish game ${lastNumber} first`);
    }
  } else if (gameNumber < lastNumber) {
    // Earlier games can be corrected, but not in a way that changes how the match unfolded.
    const oldSide = gameWinner(existing.team1Score, existing.team2Score, target);
    if (newSide === null || newSide !== oldSide) {
      throw conflict("Later games have been recorded, so this game's result can't change");
    }
  }

  const games = [...match.games.filter((g) => g.gameNumber !== gameNumber), { gameNumber, team1Score, team2Score }];
  const after = matchOutcome(games, rules);
  const newWinnerId = after.winner ? winnerTeam(match, after.winner) : null;
  const resultChanged = newWinnerId !== match.winnerId;

  // Taking a result back or changing it moves players who may already be waiting downstream.
  if (resultChanged && match.winnerId) {
    await assertDownstreamNotStarted(tx, match);
    await retract(tx, match);
  }

  const now = new Date();
  await tx.game.upsert({
    where: { matchId_gameNumber: { matchId: match.id, gameNumber } },
    update: {
      team1Score,
      team2Score,
      winnerId: newSide ? winnerTeam(match, newSide) : null,
      completedAt: newSide ? (existing?.completedAt ?? now) : null,
    },
    create: {
      matchId: match.id,
      gameNumber,
      team1Score,
      team2Score,
      winnerId: newSide ? winnerTeam(match, newSide) : null,
      completedAt: newSide ? now : null,
    },
  });

  const started = match.actualStartTime ?? now;
  if (newWinnerId) {
    await tx.match.update({ where: { id: match.id }, data: { status: "COMPLETED", winnerId: newWinnerId, actualStartTime: started } });
    // A score correction that leaves the winner alone has nothing new to move.
    if (resultChanged) await advance(tx, match, newWinnerId, loserTeam(match, after.winner!));
  } else {
    const status = after.drawn ? "COMPLETED" : "IN_PROGRESS";
    await tx.match.update({ where: { id: match.id }, data: { status, winnerId: null, actualStartTime: started } });
  }
}

/**
 * Replaces a match's whole score, as an organizer enters it, with the same rules about what
 * can still change as scoring a game at a time. No sets clears it. `from` is the score they
 * were looking at, so one that came in since from the court isn't written over. A forfeit
 * gives the match to a team whatever its sets so far, as long as they don't decide it.
 */
export async function saveScore(tx: Tx, input: { matchId: string; sets: SetScore[]; from: SetScore[]; forfeitWinnerId?: string | null; fromWinnerId?: string | null }) {
  const match = await lockAndLoad(tx, input.matchId);
  requireTeams(match);
  const plain = (sets: SetScore[]) => JSON.stringify(sets.map((s) => [s.team1Score, s.team2Score]));
  if (plain(match.games) !== plain(input.from) || (input.fromWinnerId !== undefined && input.fromWinnerId !== match.winnerId)) throw conflict("This score changed while you were editing it. Close it and look again.");
  if (match.status === "COMPLETED") await assertNotMovedOn(tx, match.stageId);
  const judged = judgeSets(input.sets, await loadRules(tx, match));
  if ("problem" in judged) throw badRequest(judged.problem);

  const { forfeitWinnerId } = input;
  if (forfeitWinnerId && forfeitWinnerId !== match.team1Id && forfeitWinnerId !== match.team2Id) throw badRequest("Winner must be one of the match's teams");
  const { drawn } = judged.outcome;
  if (forfeitWinnerId && (judged.outcome.winner || drawn)) throw badRequest(decidedText);
  const winner: Side | null = forfeitWinnerId ? (forfeitWinnerId === match.team1Id ? 1 : 2) : judged.outcome.winner;
  const winnerId = winner ? winnerTeam(match, winner) : null;
  const resultChanged = winnerId !== match.winnerId;
  if (resultChanged && match.winnerId) {
    await assertDownstreamNotStarted(tx, match);
    await retract(tx, match);
  }

  const now = new Date();
  await tx.game.deleteMany({ where: { matchId: match.id } });
  await tx.game.createMany({
    data: input.sets.map((set, i) => {
      const side = judged.sets[i]!;
      const finished = match.games.find((g) => g.gameNumber === i + 1)?.completedAt ?? now;
      return { matchId: match.id, gameNumber: i + 1, team1Score: set.team1Score, team2Score: set.team2Score, winnerId: side && winnerTeam(match, side), completedAt: side ? finished : null };
    }),
  });
  const status = winner || drawn ? "COMPLETED" : input.sets.length > 0 ? "IN_PROGRESS" : "SCHEDULED";
  await tx.match.update({ where: { id: match.id }, data: { status, winnerId, actualStartTime: status === "SCHEDULED" ? null : (match.actualStartTime ?? now) } });
  if (winner && resultChanged) await advance(tx, match, winnerId!, loserTeam(match, winner));
}

/** Ends a match without it being played out (a forfeit or walkover), and moves the players on. */
export async function completeByForfeit(tx: Tx, input: { matchId: string; winnerId: string }) {
  const match = await lockAndLoad(tx, input.matchId);
  requireTeams(match);
  if (input.winnerId !== match.team1Id && input.winnerId !== match.team2Id) {
    throw badRequest("Winner must be one of the match's teams");
  }
  if (match.status === "COMPLETED" && match.winnerId === input.winnerId) return;
  if (match.status === "COMPLETED" && !match.winnerId) {
    throw conflict("This match was drawn on its games. Edit the last game to change the result.");
  }

  if (match.status === "COMPLETED") {
    await assertNotMovedOn(tx, match.stageId);
    await assertDownstreamNotStarted(tx, match);
    await retract(tx, match);
  }
  const side: Side = input.winnerId === match.team1Id ? 1 : 2;
  await tx.match.update({
    where: { id: match.id },
    data: { status: "COMPLETED", winnerId: input.winnerId, actualStartTime: match.actualStartTime ?? new Date() },
  });
  await advance(tx, match, input.winnerId, loserTeam(match, side));
}

/** Undoes a forfeit. A match decided by its games is changed by editing its last game instead. */
export async function reopenMatch(tx: Tx, matchId: string) {
  const match = await lockAndLoad(tx, matchId);
  if (match.status !== "COMPLETED") throw conflict("Only a completed match can be reopened");
  const { winner, drawn } = matchOutcome(match.games, await loadRules(tx, match));
  if (winner || drawn) {
    throw conflict("This match was decided by its games. Edit the last game to change the result.");
  }
  await assertNotMovedOn(tx, match.stageId);
  await assertDownstreamNotStarted(tx, match);
  await retract(tx, match);
  await tx.match.update({
    where: { id: match.id },
    data: { status: match.games.length > 0 ? "IN_PROGRESS" : "SCHEDULED", winnerId: null },
  });
}
