import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure } from "../trpc";
import { formatTemplateInput, readStages } from "../../lib/eventFormat";

// Event formats people save to use again. Each belongs to one person, and only they see it.
export const templateRouter = router({
  listMine: protectedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.prisma.formatTemplate.findMany({
      where: { ownerId: ctx.userId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, teamSize: true, entryCap: true, days: true, stages: true },
    });
    // One that can't be read can't be applied, so it isn't offered.
    return rows.flatMap((t) => {
      const stages = readStages(t.stages);
      return stages ? [{ ...t, stages }] : [];
    });
  }),

  // Saving under a name you already have, in any case, replaces that template.
  save: protectedProcedure.input(formatTemplateInput).mutation(({ ctx, input }) =>
    ctx.prisma.$transaction(async (tx) => {
      const old = await tx.formatTemplate.findFirst({
        where: { ownerId: ctx.userId, name: { equals: input.name, mode: "insensitive" } },
        select: { id: true },
      });
      const select = { id: true, name: true } as const;
      return old
        ? tx.formatTemplate.update({ where: { id: old.id }, data: input, select })
        : tx.formatTemplate.create({ data: { ...input, ownerId: ctx.userId }, select });
    })
  ),

  delete: protectedProcedure.input(z.object({ id: z.string() })).mutation(async ({ ctx, input }) => {
    const { count } = await ctx.prisma.formatTemplate.deleteMany({ where: { id: input.id, ownerId: ctx.userId } });
    if (count === 0) throw new TRPCError({ code: "NOT_FOUND", message: "Template not found" });
  }),
});
