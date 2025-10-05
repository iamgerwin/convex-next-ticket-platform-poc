import { v } from "convex/values";
import { mutation } from "../_generated/server";
import { getCurrentUser } from "../auth";

const CART_EXPIRY_MINUTES = 15;

/**
 * Add seat to cart with atomic reservation
 */
export const addToCart = mutation({
  args: {
    eventId: v.id("events"),
    seatId: v.id("seats"),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) {
      throw new Error("Authentication required");
    }

    // Check if event is in selling_tickets state
    const event = await ctx.db.get(args.eventId);
    if (!event) {
      throw new Error("Event not found");
    }
    if (event.state !== "selling_tickets") {
      throw new Error("Event is not currently selling tickets");
    }

    // Check if seat exists and is active
    const seat = await ctx.db.get(args.seatId);
    if (!seat || !seat.isActive) {
      throw new Error("Seat not available");
    }

    // Check if seat is already reserved or sold
    const existingTicket = await ctx.db
      .query("tickets")
      .withIndex("by_event_and_seat", (q) =>
        q.eq("eventId", args.eventId).eq("seatId", args.seatId)
      )
      .filter((q) =>
        q.or(
          q.eq(q.field("state"), "in_cart"),
          q.eq(q.field("state"), "checking_out"),
          q.eq(q.field("state"), "paid"),
          q.eq(q.field("state"), "used")
        )
      )
      .first();

    if (existingTicket) {
      throw new Error("Seat already reserved or sold");
    }

    // Check if already in cart
    const existingCart = await ctx.db
      .query("carts")
      .withIndex("by_seat", (q) => q.eq("seatId", args.seatId))
      .first();

    if (existingCart) {
      if (existingCart.userId === user._id) {
        throw new Error("Seat already in your cart");
      }
      if (existingCart.expiresAt > Date.now()) {
        throw new Error("Seat currently reserved by another user");
      }
      // Remove expired cart item
      await ctx.db.delete(existingCart._id);
    }

    // Get pricing for this seat type
    const seatType = await ctx.db.get(seat.seatTypeId);
    if (!seatType) {
      throw new Error("Seat type not found");
    }

    const pricing = await ctx.db
      .query("eventPricing")
      .withIndex("by_event_and_seat_type", (q) =>
        q.eq("eventId", args.eventId).eq("seatTypeId", seat.seatTypeId)
      )
      .first();

    if (!pricing) {
      throw new Error("Pricing not found for this seat type");
    }

    if (pricing.availableQuantity <= pricing.soldQuantity) {
      throw new Error("No seats available for this type");
    }

    // Add to cart with expiration
    const cartId = await ctx.db.insert("carts", {
      userId: user._id,
      eventId: args.eventId,
      seatId: args.seatId,
      price: pricing.price,
      currency: pricing.currency,
      expiresAt: Date.now() + CART_EXPIRY_MINUTES * 60 * 1000,
      createdAt: Date.now(),
    });

    return { cartId, expiresAt: Date.now() + CART_EXPIRY_MINUTES * 60 * 1000 };
  },
});

/**
 * Remove seat from cart
 */
export const removeFromCart = mutation({
  args: {
    cartId: v.id("carts"),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) {
      throw new Error("Authentication required");
    }

    const cartItem = await ctx.db.get(args.cartId);
    if (!cartItem) {
      throw new Error("Cart item not found");
    }

    if (cartItem.userId !== user._id) {
      throw new Error("Unauthorized");
    }

    await ctx.db.delete(args.cartId);
    return { success: true };
  },
});

/**
 * Checkout - convert cart items to tickets atomically
 */
export const checkout = mutation({
  args: {
    cartIds: v.array(v.id("carts")),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) {
      throw new Error("Authentication required");
    }

    if (args.cartIds.length === 0) {
      throw new Error("No items to checkout");
    }

    const checkoutSessionId = `checkout_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const ticketIds: any[] = [];

    // Process all cart items atomically
    for (const cartId of args.cartIds) {
      const cartItem = await ctx.db.get(cartId);
      if (!cartItem) {
        throw new Error(`Cart item ${cartId} not found`);
      }

      if (cartItem.userId !== user._id) {
        throw new Error("Unauthorized cart item access");
      }

      if (cartItem.expiresAt < Date.now()) {
        throw new Error("Cart item expired");
      }

      // Verify seat is still available
      const existingTicket = await ctx.db
        .query("tickets")
        .withIndex("by_event_and_seat", (q) =>
          q.eq("eventId", cartItem.eventId).eq("seatId", cartItem.seatId)
        )
        .filter((q) =>
          q.or(
            q.eq(q.field("state"), "checking_out"),
            q.eq(q.field("state"), "paid"),
            q.eq(q.field("state"), "used")
          )
        )
        .first();

      if (existingTicket) {
        throw new Error("Seat no longer available");
      }

      // Create ticket in checking_out state
      const ticketId = await ctx.db.insert("tickets", {
        eventId: cartItem.eventId,
        seatId: cartItem.seatId,
        userId: user._id,
        state: "checking_out",
        price: cartItem.price,
        currency: cartItem.currency,
        checkoutSessionId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      ticketIds.push(ticketId);

      // Remove from cart
      await ctx.db.delete(cartId);
    }

    return { checkoutSessionId, ticketIds };
  },
});

/**
 * Complete payment - transition tickets from checking_out to paid
 */
export const completePayment = mutation({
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
      .withIndex("by_checkout_session", (q) =>
        q.eq("checkoutSessionId", args.checkoutSessionId)
      )
      .collect();

    if (tickets.length === 0) {
      throw new Error("No tickets found for this checkout session");
    }

    // Verify all tickets belong to user
    for (const ticket of tickets) {
      if (ticket.userId !== user._id) {
        throw new Error("Unauthorized");
      }
      if (ticket.state !== "checking_out") {
        throw new Error("Invalid ticket state");
      }
    }

    // Update all tickets to paid state
    for (const ticket of tickets) {
      await ctx.db.patch(ticket._id, {
        state: "paid",
        purchasedAt: Date.now(),
        updatedAt: Date.now(),
      });

      // Update event pricing
      const seat = await ctx.db.get(ticket.seatId);
      if (seat) {
        const pricing = await ctx.db
          .query("eventPricing")
          .withIndex("by_event_and_seat_type", (q) =>
            q.eq("eventId", ticket.eventId).eq("seatTypeId", seat.seatTypeId)
          )
          .first();

        if (pricing) {
          await ctx.db.patch(pricing._id, {
            soldQuantity: pricing.soldQuantity + 1,
          });
        }
      }
    }

    return { success: true, ticketCount: tickets.length };
  },
});

/**
 * Cancel checkout - revert tickets back to available
 */
export const cancelCheckout = mutation({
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
      .withIndex("by_checkout_session", (q) =>
        q.eq("checkoutSessionId", args.checkoutSessionId)
      )
      .collect();

    for (const ticket of tickets) {
      if (ticket.userId !== user._id) {
        throw new Error("Unauthorized");
      }
      await ctx.db.delete(ticket._id);
    }

    return { success: true };
  },
});

/**
 * Use ticket - mark as used
 */
export const useTicket = mutation({
  args: {
    ticketId: v.id("tickets"),
  },
  handler: async (ctx, args) => {
    const user = await getCurrentUser(ctx);
    if (!user) {
      throw new Error("Authentication required");
    }

    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) {
      throw new Error("Ticket not found");
    }

    if (ticket.state !== "paid") {
      throw new Error("Ticket must be paid to be used");
    }

    // Only organizer staff/admin or moderator/super_admin can mark tickets as used
    if (
      user.userType !== "organizer_admin" &&
      user.userType !== "organizer_staff" &&
      user.userType !== "moderator" &&
      user.userType !== "super_admin"
    ) {
      throw new Error("Insufficient permissions");
    }

    await ctx.db.patch(args.ticketId, {
      state: "used",
      usedAt: Date.now(),
      updatedAt: Date.now(),
    });

    return { success: true };
  },
});
