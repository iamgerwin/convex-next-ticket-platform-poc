import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

/**
 * Run every minute to check and update event states
 * - Start events that have reached their start time
 * - Mark events as done when they finish
 */
crons.interval(
  "update-event-states",
  { minutes: 1 },
  internal.crons.updateEventStates
);

/**
 * Clean up expired cart items every 5 minutes
 */
crons.interval(
  "cleanup-expired-carts",
  { minutes: 5 },
  internal.crons.cleanupExpiredCarts
);

export default crons;
