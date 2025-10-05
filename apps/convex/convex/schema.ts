import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

/**
 * User Types:
 * - seller
 * - customer
 * - organizer_admin
 * - organizer_staff
 * - moderator
 * - super_admin
 */
export const UserType = v.union(
  v.literal("seller"),
  v.literal("customer"),
  v.literal("organizer_admin"),
  v.literal("organizer_staff"),
  v.literal("moderator"),
  v.literal("super_admin")
);

/**
 * Ticket States:
 * in_cart → checking_out → paid → used
 * Additional: refunded, cancelled
 */
export const TicketState = v.union(
  v.literal("in_cart"),
  v.literal("checking_out"),
  v.literal("paid"),
  v.literal("used"),
  v.literal("refunded"),
  v.literal("cancelled")
);

/**
 * Event States:
 * upcoming → selling_tickets → sold_out → on_going → done
 * Additional: postponed, cancelled
 */
export const EventState = v.union(
  v.literal("upcoming"),
  v.literal("selling_tickets"),
  v.literal("sold_out"),
  v.literal("on_going"),
  v.literal("done"),
  v.literal("postponed"),
  v.literal("cancelled")
);

export default defineSchema({
  ...authTables,

  users: defineTable({
    name: v.optional(v.string()),
    email: v.string(),
    emailVerificationTime: v.optional(v.number()),
    phone: v.optional(v.string()),
    phoneNumberVerified: v.optional(v.boolean()),
    image: v.optional(v.string()),
    isAnonymous: v.optional(v.boolean()),
    userType: UserType,
    organizerId: v.optional(v.id("organizers")),
  })
    .index("by_email", ["email"])
    .index("by_organizer", ["organizerId"]),

  organizers: defineTable({
    name: v.string(),
    description: v.optional(v.string()),
    logo: v.optional(v.string()),
    website: v.optional(v.string()),
    contactEmail: v.string(),
    contactPhone: v.optional(v.string()),
    isActive: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_active", ["isActive"]),

  venues: defineTable({
    name: v.string(),
    address: v.string(),
    city: v.string(),
    state: v.optional(v.string()),
    country: v.string(),
    postalCode: v.optional(v.string()),
    capacity: v.number(),
    description: v.optional(v.string()),
    images: v.optional(v.array(v.string())),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_city", ["city"])
    .index("by_country", ["country"]),

  seatTypes: defineTable({
    venueId: v.id("venues"),
    name: v.string(),
    description: v.optional(v.string()),
    color: v.optional(v.string()),
    position: v.number(),
  }).index("by_venue", ["venueId"]),

  seats: defineTable({
    venueId: v.id("venues"),
    seatTypeId: v.id("seatTypes"),
    seatNumber: v.string(),
    row: v.optional(v.string()),
    section: v.optional(v.string()),
    isActive: v.boolean(),
  })
    .index("by_venue", ["venueId"])
    .index("by_seat_type", ["seatTypeId"])
    .index("by_seat_number", ["venueId", "seatNumber"]),

  events: defineTable({
    name: v.string(),
    description: v.optional(v.string()),
    venueId: v.id("venues"),
    organizerId: v.id("organizers"),
    eventType: v.string(),
    startTime: v.number(),
    endTime: v.number(),
    state: EventState,
    images: v.optional(v.array(v.string())),
    tags: v.optional(v.array(v.string())),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_venue", ["venueId"])
    .index("by_organizer", ["organizerId"])
    .index("by_state", ["state"])
    .index("by_start_time", ["startTime"])
    .index("by_state_and_start_time", ["state", "startTime"]),

  eventPricing: defineTable({
    eventId: v.id("events"),
    seatTypeId: v.id("seatTypes"),
    price: v.number(),
    currency: v.string(),
    availableQuantity: v.number(),
    soldQuantity: v.number(),
  })
    .index("by_event", ["eventId"])
    .index("by_event_and_seat_type", ["eventId", "seatTypeId"]),

  tickets: defineTable({
    eventId: v.id("events"),
    seatId: v.id("seats"),
    userId: v.id("users"),
    state: TicketState,
    price: v.number(),
    currency: v.string(),
    purchasedAt: v.optional(v.number()),
    usedAt: v.optional(v.number()),
    refundedAt: v.optional(v.number()),
    cancelledAt: v.optional(v.number()),
    checkoutSessionId: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_event", ["eventId"])
    .index("by_user", ["userId"])
    .index("by_state", ["state"])
    .index("by_seat", ["seatId"])
    .index("by_event_and_seat", ["eventId", "seatId"])
    .index("by_user_and_state", ["userId", "state"])
    .index("by_checkout_session", ["checkoutSessionId"]),

  carts: defineTable({
    userId: v.id("users"),
    eventId: v.id("events"),
    seatId: v.id("seats"),
    price: v.number(),
    currency: v.string(),
    expiresAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_event", ["eventId"])
    .index("by_seat", ["seatId"])
    .index("by_expires", ["expiresAt"])
    .index("by_user_and_event", ["userId", "eventId"]),
});
