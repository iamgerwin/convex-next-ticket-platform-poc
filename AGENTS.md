# AI Agent Guidelines

This document provides conventions and guidelines for AI assistants working on this project.

## Project Overview

This is a real-time ticket-buying platform POC built with Convex (backend) and Next.js 15 (frontend) in a pnpm workspace monorepo.

## Architecture Principles

### 1. Monorepo Structure

```
/
├── apps/
│   ├── frontend/    # Next.js 15 application
│   └── convex/      # Convex backend functions
└── packages/
    └── types/       # Shared TypeScript types
```

**Rules:**
- Frontend must NEVER import Convex server modules (enforced by ESLint)
- Shared types live in `@ticket-platform/types`
- Use workspace protocol: `"@ticket-platform/types": "workspace:*"`

### 2. Import Boundaries

**Frontend (`apps/frontend/`):**
```typescript
// ✅ ALLOWED
import { UserType, EventState } from "@ticket-platform/types";
import { api } from "@/convex"; // Generated Convex API

// ❌ FORBIDDEN
import { mutation } from "convex/server";
import { requireRole } from "../convex/convex/auth";
```

**Convex (`apps/convex/`):**
```typescript
// ✅ ALLOWED
import { UserType } from "@ticket-platform/types";
import { mutation } from "convex/server";
import { requireRole } from "./auth";
```

### 3. Type Safety

- All entities use shared types from `@ticket-platform/types`
- State machines are defined in shared types
- RBAC permissions centralized in shared types
- Never duplicate type definitions

## Coding Conventions

### 1. File Organization

**Convex Functions:**
- Mutations: `apps/convex/convex/mutations/{domain}.ts`
- Queries: `apps/convex/convex/queries/{domain}.ts`
- Crons: `apps/convex/convex/crons/{jobName}.ts`
- Schema: `apps/convex/convex/schema.ts`

**Frontend:**
- Pages: `apps/frontend/app/{route}/page.tsx`
- Components: `apps/frontend/components/{component}.tsx`
- Utilities: `apps/frontend/lib/{utility}.ts`

### 2. Naming Conventions

**Functions:**
- Mutations: `createEvent`, `updateTicket`, `addToCart` (verb + noun)
- Queries: `getEvent`, `getAvailableSeats`, `getUserTickets` (get + noun)
- Crons: `updateEventStates`, `cleanupExpiredCarts` (descriptive action)

**Files:**
- camelCase for functions: `tickets.ts`, `events.ts`
- PascalCase for components: `EventCard.tsx`, `SeatMap.tsx`
- kebab-case for routes: `event-details/page.tsx`

### 3. State Management

**Ticket States:**
```
in_cart → checking_out → paid → used
    ↓           ↓          ↓
cancelled   cancelled   refunded
```

**Event States:**
```
upcoming → selling_tickets → sold_out → on_going → done
    ↓            ↓              ↓
postponed    postponed      postponed
    ↓            ↓              ↓
cancelled    cancelled      cancelled
```

**Always:**
- Validate state transitions using `canTransitionTicket()` or `canTransitionEvent()`
- Update `updatedAt` timestamp on state changes
- Check authorization before state transitions

## Authentication & Authorization

### Role Hierarchy

```
super_admin > moderator > organizer_admin > organizer_staff > seller/customer
```

### Implementing Protected Operations

```typescript
// Convex mutation
export const createEvent = mutation({
  args: { /* ... */ },
  handler: async (ctx, args) => {
    // Always check role first
    const user = await requireRole(ctx, ["organizer_admin", "super_admin"]);

    // Verify organizer access if needed
    if (user.userType === "organizer_admin" && user.organizerId !== args.organizerId) {
      throw new Error("Cannot create events for other organizers");
    }

    // Proceed with mutation
  },
});
```

### Frontend Role Guards

```typescript
// Use shared permission helper
import { hasPermission } from "@ticket-platform/types";

if (hasPermission(user.userType, "create_events")) {
  // Show create event button
}
```

## Database Conventions

### 1. Indexes

Always add indexes for:
- Foreign keys used in filters
- Fields used in `withIndex()` queries
- Compound indexes for common query patterns

### 2. Timestamps

Standard fields:
- `createdAt: number` - Always set on insert
- `updatedAt: number` - Always update on patch
- Use `Date.now()` for all timestamps

### 3. Soft Deletes

For auditing:
- Add `isActive: boolean` for soft deletes
- Add `deletedAt?: number` timestamp
- Filter inactive records in queries

## Testing Conventions

### 1. Test Files

```
{component}.test.ts     # Unit tests
{feature}.spec.ts       # E2E tests
{component}.stories.ts  # Storybook stories
```

### 2. Test Structure

```typescript
describe("Feature Name", () => {
  it("should do expected behavior", async () => {
    // Arrange
    // Act
    // Assert
  });

  it("should prevent invalid action", async () => {
    await expect(/* ... */).rejects.toThrow("Error message");
  });
});
```

### 3. Test Data

- Use `seedTestData()` helper for consistent setup
- Clean up with `cleanupTestData()` after tests
- Never use production data in tests

## Commit Conventions

Follow Conventional Commits:

```
type(scope): subject

body

footer
```

**Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation only
- `refactor`: Code refactoring
- `test`: Adding tests
- `chore`: Tooling, dependencies

**Rules:**
- NO AI-related mentions (Claude, ChatGPT, Generated by, Co-authored-by)
- Professional, human-readable messages
- Present tense, imperative mood
- Reference issues when applicable

**Examples:**
```
feat: add real-time seat availability

Implement live queries for seat selection to prevent double-booking.
Uses Convex reactive queries with 15-minute cart expiry.

Closes #123
```

## Error Handling

### Convex Functions

```typescript
export const myMutation = mutation({
  handler: async (ctx, args) => {
    // Validate input
    if (!args.eventId) {
      throw new Error("Event ID is required");
    }

    // Check authorization
    const user = await getCurrentUser(ctx);
    if (!user) {
      throw new Error("Authentication required");
    }

    // Verify resource exists
    const event = await ctx.db.get(args.eventId);
    if (!event) {
      throw new Error("Event not found");
    }

    // Business logic validation
    if (event.state !== "selling_tickets") {
      throw new Error("Event is not currently selling tickets");
    }

    // Proceed with operation
  },
});
```

### Frontend

```typescript
try {
  await addToCart({ eventId, seatId });
  toast.success("Seat added to cart");
} catch (error) {
  if (error instanceof Error) {
    toast.error(error.message);
  } else {
    toast.error("An unexpected error occurred");
  }
}
```

## Performance Best Practices

### 1. Database Queries

- Use indexes for all filtered queries
- Limit results with `.take(n)`
- Enrich data in parallel with `Promise.all()`
- Avoid N+1 queries

### 2. Real-Time Updates

- Use live queries only when needed
- Debounce rapid updates
- Implement optimistic updates for UX

### 3. Frontend

- Use React Server Components by default
- Client Components only when needed (interactivity, hooks)
- Lazy load heavy components
- Implement pagination for long lists

## Security Checklist

Before committing code:

- [ ] Role checks on all mutations
- [ ] Input validation with Convex validators
- [ ] User owns resources being modified
- [ ] State transitions are valid
- [ ] No server code imported in frontend
- [ ] Sensitive data not logged
- [ ] CORS configured correctly
- [ ] Environment variables not committed

## Documentation Standards

### Code Comments

```typescript
/**
 * Add seat to cart with atomic reservation
 *
 * Validates seat availability and creates a 15-minute reservation.
 * Throws if seat is already reserved or sold.
 *
 * @throws {Error} Seat already reserved or sold
 * @throws {Error} Event not selling tickets
 */
export const addToCart = mutation({
  // ...
});
```

### README Updates

When adding features:
1. Update main README.md
2. Add to relevant docs/ files
3. Update diagrams if architecture changes
4. Add to PROJECT_SUMMARY.md checklist

## Common Patterns

### 1. Cart Operations

```typescript
// Always check expiry
if (cartItem.expiresAt < Date.now()) {
  throw new Error("Cart item expired");
}

// Always verify seat availability
const existingTicket = await ctx.db
  .query("tickets")
  .withIndex("by_event_and_seat", (q) =>
    q.eq("eventId", eventId).eq("seatId", seatId)
  )
  .filter((q) =>
    q.or(
      q.eq(q.field("state"), "paid"),
      q.eq(q.field("state"), "used")
    )
  )
  .first();
```

### 2. Atomic Checkout

```typescript
// Create checkout session ID
const checkoutSessionId = `checkout_${Date.now()}_${Math.random().toString(36).substring(7)}`;

// Create all tickets in checking_out state
for (const cartItem of cartItems) {
  await ctx.db.insert("tickets", {
    state: "checking_out",
    checkoutSessionId,
    // ...
  });
}

// On payment success, update to paid
await ctx.db.patch(ticketId, {
  state: "paid",
  purchasedAt: Date.now(),
});
```

### 3. Real-Time Queries

```typescript
// Frontend
const events = useQuery(api.queries.events.getEvents, {
  state: "selling_tickets",
});

// Auto-updates when data changes
// No manual polling needed
```

## Deployment Checklist

Before deploying:

- [ ] All tests passing
- [ ] TypeScript compiles without errors
- [ ] Linting passes
- [ ] Environment variables configured
- [ ] Database migrations complete
- [ ] Cron jobs scheduled
- [ ] Error monitoring set up
- [ ] Performance tested

## Getting Help

1. Check existing docs: README.md, INSTALLATION.md, TESTING.md
2. Review diagrams: docs/diagrams.md
3. Check implementation: docs/PROJECT_SUMMARY.md
4. Review shared types: packages/types/index.ts
5. Open GitHub issue for questions

## Quick Reference

**Start dev environment:**
```bash
pnpm install
pnpm dev
```

**Run tests:**
```bash
pnpm test          # Unit tests
pnpm test:e2e      # E2E tests
```

**Deploy:**
```bash
cd apps/convex && convex deploy --prod
cd apps/frontend && vercel --prod
```

**Add dependency:**
```bash
# Frontend
cd apps/frontend && pnpm add package-name

# Convex
cd apps/convex && pnpm add package-name

# Shared (root)
pnpm add -w package-name
```

---

**Remember:** This is a POC focused on real-time seat selection, atomic checkout, and RBAC. Prioritize these core features over additional functionality.
