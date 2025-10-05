import { v } from "convex/values";
import { query } from "../_generated/server";

/**
 * Get all events with optional filtering
 */
export const getEvents = query({
  args: {
    state: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let eventsQuery = ctx.db.query("events");

    if (args.state) {
      eventsQuery = eventsQuery.withIndex("by_state", (q) => q.eq("state", args.state as any));
    }

    const events = await eventsQuery.order("desc").take(args.limit || 50);

    // Enrich with venue and organizer info
    const enrichedEvents = await Promise.all(
      events.map(async (event) => {
        const venue = await ctx.db.get(event.venueId);
        const organizer = await ctx.db.get(event.organizerId);
        return {
          ...event,
          venue,
          organizer,
        };
      })
    );

    return enrichedEvents;
  },
});

/**
 * Get single event by ID
 */
export const getEvent = query({
  args: {
    eventId: v.id("events"),
  },
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (!event) {
      return null;
    }

    const venue = await ctx.db.get(event.venueId);
    const organizer = await ctx.db.get(event.organizerId);

    // Get pricing info
    const pricing = await ctx.db
      .query("eventPricing")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();

    const pricingWithTypes = await Promise.all(
      pricing.map(async (p) => {
        const seatType = await ctx.db.get(p.seatTypeId);
        return {
          ...p,
          seatType,
        };
      })
    );

    return {
      ...event,
      venue,
      organizer,
      pricing: pricingWithTypes,
    };
  },
});

/**
 * Get available seats for an event
 */
export const getAvailableSeats = query({
  args: {
    eventId: v.id("events"),
  },
  handler: async (ctx, args) => {
    const event = await ctx.db.get(args.eventId);
    if (!event) {
      throw new Error("Event not found");
    }

    // Get all seats for the venue
    const allSeats = await ctx.db
      .query("seats")
      .withIndex("by_venue", (q) => q.eq("venueId", event.venueId))
      .filter((q) => q.eq(q.field("isActive"), true))
      .collect();

    // Get all sold/reserved tickets for this event
    const soldTickets = await ctx.db
      .query("tickets")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .filter((q) =>
        q.or(
          q.eq(q.field("state"), "in_cart"),
          q.eq(q.field("state"), "checking_out"),
          q.eq(q.field("state"), "paid"),
          q.eq(q.field("state"), "used")
        )
      )
      .collect();

    // Get all reserved carts (not expired)
    const now = Date.now();
    const reservedCarts = await ctx.db
      .query("carts")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .filter((q) => q.gt(q.field("expiresAt"), now))
      .collect();

    const soldSeatIds = new Set(soldTickets.map((t) => t.seatId));
    const reservedSeatIds = new Set(reservedCarts.map((c) => c.seatId));

    // Mark seats as available/unavailable
    const seatsWithAvailability = await Promise.all(
      allSeats.map(async (seat) => {
        const seatType = await ctx.db.get(seat.seatTypeId);
        const pricing = await ctx.db
          .query("eventPricing")
          .withIndex("by_event_and_seat_type", (q) =>
            q.eq("eventId", args.eventId).eq("seatTypeId", seat.seatTypeId)
          )
          .first();

        return {
          ...seat,
          seatType,
          pricing,
          isAvailable: !soldSeatIds.has(seat._id) && !reservedSeatIds.has(seat._id),
          isReserved: reservedSeatIds.has(seat._id),
          isSold: soldSeatIds.has(seat._id),
        };
      })
    );

    return seatsWithAvailability;
  },
});

/**
 * Get upcoming events (selling_tickets state and start time in future)
 */
export const getUpcomingEvents = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();

    const events = await ctx.db
      .query("events")
      .withIndex("by_state_and_start_time", (q) =>
        q.eq("state", "selling_tickets").gt("startTime", now)
      )
      .order("asc")
      .take(20);

    const enrichedEvents = await Promise.all(
      events.map(async (event) => {
        const venue = await ctx.db.get(event.venueId);
        const organizer = await ctx.db.get(event.organizerId);
        return {
          ...event,
          venue,
          organizer,
        };
      })
    );

    return enrichedEvents;
  },
});
