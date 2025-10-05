import { v } from "convex/values";
import { query } from "../_generated/server";
import { getCurrentUser } from "../auth";

/**
 * Get user's cart items
 */
export const getCart = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) {
      return [];
    }

    const now = Date.now();
    const cartItems = await ctx.db
      .query("carts")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .filter((q) => q.gt(q.field("expiresAt"), now))
      .collect();

    const enrichedCart = await Promise.all(
      cartItems.map(async (item) => {
        const event = await ctx.db.get(item.eventId);
        const seat = await ctx.db.get(item.seatId);
        let seatType = null;
        if (seat) {
          seatType = await ctx.db.get(seat.seatTypeId);
        }
        return {
          ...item,
          event,
          seat,
          seatType,
        };
      })
    );

    return enrichedCart;
  },
});

/**
 * Get user's tickets
 */
export const getUserTickets = query({
  args: {
    state: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) {
      return [];
    }

    let ticketsQuery = ctx.db.query("tickets").withIndex("by_user", (q) => q.eq("userId", user._id));

    if (args.state) {
      ticketsQuery = ticketsQuery.filter((q) => q.eq(q.field("state"), args.state as any));
    }

    const tickets = await ticketsQuery.order("desc").collect();

    const enrichedTickets = await Promise.all(
      tickets.map(async (ticket) => {
        const event = await ctx.db.get(ticket.eventId);
        const seat = await ctx.db.get(ticket.seatId);
        let seatType = null;
        let venue = null;

        if (seat) {
          seatType = await ctx.db.get(seat.seatTypeId);
          venue = await ctx.db.get(seat.venueId);
        }

        return {
          ...ticket,
          event,
          seat,
          seatType,
          venue,
        };
      })
    );

    return enrichedTickets;
  },
});

/**
 * Get ticket by ID
 */
export const getTicket = query({
  args: {
    ticketId: v.id("tickets"),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    const ticket = await ctx.db.get(args.ticketId);

    if (!ticket) {
      return null;
    }

    // Only ticket owner or staff can view ticket details
    if (user) {
      const isOwner = ticket.userId === user._id;
      const isStaff =
        user.userType === "organizer_admin" ||
        user.userType === "organizer_staff" ||
        user.userType === "moderator" ||
        user.userType === "super_admin";

      if (!isOwner && !isStaff) {
        throw new Error("Unauthorized");
      }
    } else {
      throw new Error("Authentication required");
    }

    const event = await ctx.db.get(ticket.eventId);
    const seat = await ctx.db.get(ticket.seatId);
    let seatType = null;
    let venue = null;

    if (seat) {
      seatType = await ctx.db.get(seat.seatTypeId);
      venue = await ctx.db.get(seat.venueId);
    }

    return {
      ...ticket,
      event,
      seat,
      seatType,
      venue,
    };
  },
});

/**
 * Get tickets by checkout session
 */
export const getTicketsByCheckoutSession = query({
  args: {
    checkoutSessionId: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) {
      throw new Error("Authentication required");
    }

    const tickets = await ctx.db
      .query("tickets")
      .withIndex("by_checkout_session", (q) => q.eq("checkoutSessionId", args.checkoutSessionId))
      .collect();

    // Verify all tickets belong to user
    const userTickets = tickets.filter((t) => t.userId === user._id);
    if (userTickets.length === 0) {
      return [];
    }

    const enrichedTickets = await Promise.all(
      userTickets.map(async (ticket) => {
        const event = await ctx.db.get(ticket.eventId);
        const seat = await ctx.db.get(ticket.seatId);
        let seatType = null;
        if (seat) {
          seatType = await ctx.db.get(seat.seatTypeId);
        }
        return {
          ...ticket,
          event,
          seat,
          seatType,
        };
      })
    );

    return enrichedTickets;
  },
});
