import { v } from "convex/values";
import { mutation } from "../_generated/server";
import { requireRole } from "../auth";

/**
 * Create a new event
 */
export const createEvent = mutation({
  args: {
    name: v.string(),
    description: v.optional(v.string()),
    venueId: v.id("venues"),
    organizerId: v.id("organizers"),
    eventType: v.string(),
    startTime: v.number(),
    endTime: v.number(),
    images: v.optional(v.array(v.string())),
    tags: v.optional(v.array(v.string())),
    pricing: v.array(
      v.object({
        seatTypeId: v.id("seatTypes"),
        price: v.number(),
        currency: v.string(),
        availableQuantity: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, ["organizer_admin", "super_admin"]);

    // Verify organizer access
    if (user.userType === "organizer_admin" && user.organizerId !== args.organizerId) {
      throw new Error("Cannot create events for other organizers");
    }

    // Verify venue exists
    const venue = await ctx.db.get(args.venueId);
    if (!venue) {
      throw new Error("Venue not found");
    }

    // Create event
    const eventId = await ctx.db.insert("events", {
      name: args.name,
      description: args.description,
      venueId: args.venueId,
      organizerId: args.organizerId,
      eventType: args.eventType,
      startTime: args.startTime,
      endTime: args.endTime,
      state: "upcoming",
      images: args.images,
      tags: args.tags,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    // Create pricing for each seat type
    for (const pricing of args.pricing) {
      await ctx.db.insert("eventPricing", {
        eventId,
        seatTypeId: pricing.seatTypeId,
        price: pricing.price,
        currency: pricing.currency,
        availableQuantity: pricing.availableQuantity,
        soldQuantity: 0,
      });
    }

    return { eventId };
  },
});

/**
 * Update event state
 */
export const updateEventState = mutation({
  args: {
    eventId: v.id("events"),
    newState: v.union(
      v.literal("upcoming"),
      v.literal("selling_tickets"),
      v.literal("sold_out"),
      v.literal("on_going"),
      v.literal("done"),
      v.literal("postponed"),
      v.literal("cancelled")
    ),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, ["organizer_admin", "organizer_staff", "super_admin"]);

    const event = await ctx.db.get(args.eventId);
    if (!event) {
      throw new Error("Event not found");
    }

    // Verify organizer access
    if (
      (user.userType === "organizer_admin" || user.userType === "organizer_staff") &&
      user.organizerId !== event.organizerId
    ) {
      throw new Error("Cannot modify events from other organizers");
    }

    // Validate state transition
    validateStateTransition(event.state, args.newState);

    await ctx.db.patch(args.eventId, {
      state: args.newState,
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});

/**
 * Validate event state transitions
 */
function validateStateTransition(
  currentState: string,
  newState: string
): void {
  const validTransitions: Record<string, string[]> = {
    upcoming: ["selling_tickets", "postponed", "cancelled"],
    selling_tickets: ["sold_out", "on_going", "postponed", "cancelled"],
    sold_out: ["on_going", "postponed", "cancelled"],
    on_going: ["done"],
    done: [],
    postponed: ["upcoming", "selling_tickets", "cancelled"],
    cancelled: [],
  };

  const allowed = validTransitions[currentState] || [];
  if (!allowed.includes(newState)) {
    throw new Error(
      `Invalid state transition from ${currentState} to ${newState}`
    );
  }
}

/**
 * Update event details
 */
export const updateEvent = mutation({
  args: {
    eventId: v.id("events"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    startTime: v.optional(v.number()),
    endTime: v.optional(v.number()),
    images: v.optional(v.array(v.string())),
    tags: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, ["organizer_admin", "organizer_staff", "super_admin"]);

    const event = await ctx.db.get(args.eventId);
    if (!event) {
      throw new Error("Event not found");
    }

    // Verify organizer access
    if (
      (user.userType === "organizer_admin" || user.userType === "organizer_staff") &&
      user.organizerId !== event.organizerId
    ) {
      throw new Error("Cannot modify events from other organizers");
    }

    const updates: any = {
      updatedAt: Date.now(),
    };

    if (args.name !== undefined) updates.name = args.name;
    if (args.description !== undefined) updates.description = args.description;
    if (args.startTime !== undefined) updates.startTime = args.startTime;
    if (args.endTime !== undefined) updates.endTime = args.endTime;
    if (args.images !== undefined) updates.images = args.images;
    if (args.tags !== undefined) updates.tags = args.tags;

    await ctx.db.patch(args.eventId, updates);

    return { success: true };
  },
});

/**
 * Check if event is sold out and update state accordingly
 */
export const checkSoldOut = mutation({
  args: {
    eventId: v.id("events"),
  },
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (!event) {
      throw new Error("Event not found");
    }

    if (event.state !== "selling_tickets") {
      return { isSoldOut: false };
    }

    // Check all pricing entries
    const allPricing = await ctx.db
      .query("eventPricing")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    const isSoldOut = allPricing.every(
      (p) => p.soldQuantity >= p.availableQuantity
    );

    if (isSoldOut) {
      await ctx.db.patch(args.eventId, {
        state: "sold_out",
        updatedAt: Date.now(),
      });
    }

    return { isSoldOut };
  },
});
