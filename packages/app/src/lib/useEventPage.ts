import { eventPollInterval } from "./eventPage";
import { trpc } from "./trpc";

/** An event's public pages share one read, so moving between them shows the next one at once. */
export const useEventPage = (id: string) => trpc.event.getPage.useQuery({ id }, { refetchInterval: (query) => eventPollInterval(query.state.data) });
