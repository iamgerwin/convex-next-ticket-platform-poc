/**
 * Shared types for Ticket Platform POC
 */

// User Types
export type UserType =
  | "seller"
  | "customer"
  | "organizer_admin"
  | "organizer_staff"
  | "moderator"
  | "super_admin";

// Ticket States
export type TicketState =
  | "in_cart"
  | "checking_out"
  | "paid"
  | "used"
  | "refunded"
  | "cancelled";

// Event States
export type EventState =
  | "upcoming"
  | "selling_tickets"
  | "sold_out"
  | "on_going"
  | "done"
  | "postponed"
  | "cancelled";

// Role permissions helper
export const ROLE_PERMISSIONS = {
  seller: ["view_events", "purchase_tickets"],
  customer: ["view_events", "purchase_tickets"],
  organizer_admin: [
    "view_events",
    "create_events",
    "update_events",
    "delete_events",
    "manage_organizer",
  ],
  organizer_staff: ["view_events", "update_events", "scan_tickets"],
  moderator: [
    "view_events",
    "view_all_tickets",
    "refund_tickets",
    "cancel_events",
  ],
  super_admin: ["*"],
} as const;

// State transition validation
export const VALID_TICKET_TRANSITIONS: Record<TicketState, TicketState[]> = {
  in_cart: ["checking_out", "cancelled"],
  checking_out: ["paid", "cancelled"],
  paid: ["used", "refunded"],
  used: [],
  refunded: [],
  cancelled: [],
};

export const VALID_EVENT_TRANSITIONS: Record<EventState, EventState[]> = {
  upcoming: ["selling_tickets", "postponed", "cancelled"],
  selling_tickets: ["sold_out", "on_going", "postponed", "cancelled"],
  sold_out: ["on_going", "postponed", "cancelled"],
  on_going: ["done"],
  done: [],
  postponed: ["upcoming", "selling_tickets", "cancelled"],
  cancelled: [],
};

// Helper function to check role permissions
export function hasPermission(
  userType: UserType,
  permission: string
): boolean {
  const permissions = ROLE_PERMISSIONS[userType];
  return permissions.includes("*" as any) || permissions.includes(permission as any);
}

// Helper function to validate state transitions
export function canTransitionTicket(
  current: TicketState,
  next: TicketState
): boolean {
  return VALID_TICKET_TRANSITIONS[current].includes(next);
}

export function canTransitionEvent(
  current: EventState,
  next: EventState
): boolean {
  return VALID_EVENT_TRANSITIONS[current].includes(next);
}

// Entity interfaces
export interface BaseEntity {
  _id: string;
  _creationTime: number;
}

export interface User extends BaseEntity {
  name?: string;
  email: string;
  userType: UserType;
  organizerId?: string;
}

export interface Organizer extends BaseEntity {
  name: string;
  description?: string;
  logo?: string;
  website?: string;
  contactEmail: string;
  contactPhone?: string;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Venue extends BaseEntity {
  name: string;
  address: string;
  city: string;
  state?: string;
  country: string;
  postalCode?: string;
  capacity: number;
  description?: string;
  images?: string[];
  createdAt: number;
  updatedAt: number;
}

export interface SeatType extends BaseEntity {
  venueId: string;
  name: string;
  description?: string;
  color?: string;
  position: number;
}

export interface Seat extends BaseEntity {
  venueId: string;
  seatTypeId: string;
  seatNumber: string;
  row?: string;
  section?: string;
  isActive: boolean;
}

export interface Event extends BaseEntity {
  name: string;
  description?: string;
  venueId: string;
  organizerId: string;
  eventType: string;
  startTime: number;
  endTime: number;
  state: EventState;
  images?: string[];
  tags?: string[];
  createdAt: number;
  updatedAt: number;
}

export interface EventPricing extends BaseEntity {
  eventId: string;
  seatTypeId: string;
  price: number;
  currency: string;
  availableQuantity: number;
  soldQuantity: number;
}

export interface Ticket extends BaseEntity {
  eventId: string;
  seatId: string;
  userId: string;
  state: TicketState;
  price: number;
  currency: string;
  purchasedAt?: number;
  usedAt?: number;
  refundedAt?: number;
  cancelledAt?: number;
  checkoutSessionId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface CartItem extends BaseEntity {
  userId: string;
  eventId: string;
  seatId: string;
  price: number;
  currency: string;
  expiresAt: number;
  createdAt: number;
}
