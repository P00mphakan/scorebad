import { EventEmitter } from "events";

export type RealtimeEvent = {
  type:
    | "match_updated"
    | "score_event"
    | "match_finished"
    | "checkin_updated"
    | "users_updated"
    | "orgs_updated"
    | "courts_updated"
    | "tournaments_updated";
  tournamentId?: string;
  matchId?: string;
  court?: number | null;
  version?: number;
  timestamp: string;
  payload?: unknown;
};

// Keep a single EventEmitter across Next.js hot reloads / route modules in the same Node process
const globalForBus = globalThis as unknown as {
  __cmuBadmintonBus?: EventEmitter;
};

export const realtimeBus =
  globalForBus.__cmuBadmintonBus ??
  (() => {
    const bus = new EventEmitter();
    bus.setMaxListeners(200);
    globalForBus.__cmuBadmintonBus = bus;
    return bus;
  })();

export function publishRealtimeEvent(event: RealtimeEvent): void {
  realtimeBus.emit("event", event);
}
