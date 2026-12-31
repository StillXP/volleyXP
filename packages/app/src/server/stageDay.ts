import { addDays, toDay } from "../lib/days";

/** The day a stage is played, once its tournament has dates. */
export const stageDay = (start: Date | null, event: { firstDay: number }, day: number) => start && addDays(toDay(start), event.firstDay + day - 2);
