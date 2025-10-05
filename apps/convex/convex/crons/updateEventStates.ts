import { internalMutation } from "../_generated/server";

/**
 * Internal cron job to update event states based on current time
 */
export const updateEventStates = internalMutation({
  handler: async (ctx) => {
    const now = Date.now();

    // Find events in selling_tickets or sold_out state that should be on_going
    const eventsToStart = await ctx.db
      .query("events")
      .filter((q) =>
        q.and(
          q.or(
            q.eq(q.field("state"), "selling_tickets"),
            q.eq(q.field("state"), "sold_out")
          ),
          q.lte(q.field("startTime"), now),
          q.gt(q.field("endTime"), now)
        )
      )
      .collect();

    for (const event of eventsToStart) {
      await ctx.db.patch(event._id, {
        state: "on_going",
        updatedAt: now,
      });
    }

    // Find events in on_going state that should be done
    const eventsToFinish = await ctx.db
      .query("events")
      .filter((q) =>
        q.and(
          q.eq(q.field("state"), "on_going"),
          q.lte(q.field("endTime"), now)
        )
      )
      .collect();

    for (const event of eventsToFinish) {
      await ctx.db.patch(event._id, {
        state: "done",
        updatedAt: now,
      });
    }

    return {
      eventsStarted: eventsToStart.length,
      eventsFinished: eventsToFinish.length,
    };
  },
});
