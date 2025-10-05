# Testing Guide

This document outlines the testing strategy and procedures for the Ticket Platform POC.

## Overview

The project uses a multi-layered testing approach:

- **E2E Tests (Playwright)** - Full user flows across frontend and backend
- **Integration Tests (Vitest)** - Convex functions with database interactions
- **Unit Tests (Vitest)** - Shared types and utilities

## Prerequisites

Ensure you have completed the [installation steps](./INSTALLATION.md) and have:

- Development environment running (`pnpm dev`)
- Convex deployment active
- Environment variables configured

## Test Structure

```
convex-next-ticket-platform-poc/
├── apps/
│   ├── frontend/
│   │   └── tests/
│   │       └── unit/         # Frontend unit tests
│   └── convex/
│       └── tests/
│           ├── mutations/    # Mutation tests
│           ├── queries/      # Query tests
│           └── crons/        # Cron job tests
├── tests/
│   └── e2e/                  # End-to-end tests
│       ├── auth.spec.ts
│       ├── checkout.spec.ts
│       ├── concurrency.spec.ts
│       └── events.spec.ts
└── packages/
    └── types/
        └── tests/            # Shared type tests
```

## E2E Testing with Playwright

### Setup

Install Playwright:

```bash
pnpm add -D -w @playwright/test
npx playwright install
```

### Configuration

Create `playwright.config.ts` in the root:

```typescript
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false, // Prevent race conditions
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1, // Sequential for seat reservation tests
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'cd apps/frontend && pnpm dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
});
```

### Running E2E Tests

```bash
# Run all E2E tests
pnpm test:e2e

# Run specific test file
npx playwright test tests/e2e/checkout.spec.ts

# Run in headed mode (see browser)
npx playwright test --headed

# Debug mode
npx playwright test --debug

# View test report
npx playwright show-report
```

### E2E Test Examples

#### Authentication Flow

```typescript
// tests/e2e/auth.spec.ts
import { test, expect } from '@playwright/test';

test('user can sign up and sign in', async ({ page }) => {
  await page.goto('/');

  // Sign up
  await page.click('[data-testid="sign-up-button"]');
  await page.fill('[name="email"]', 'test@example.com');
  await page.fill('[name="password"]', 'SecurePass123');
  await page.fill('[name="name"]', 'Test User');
  await page.click('[type="submit"]');

  // Verify logged in
  await expect(page.locator('[data-testid="user-menu"]')).toBeVisible();
  await expect(page.locator('text=Test User')).toBeVisible();
});

test('organizer admin can access event creation', async ({ page }) => {
  // Login as organizer_admin
  await loginAs(page, 'organizer@example.com', 'password', 'organizer_admin');

  // Navigate to create event
  await page.goto('/events/create');

  // Verify access granted
  await expect(page.locator('h1:has-text("Create Event")')).toBeVisible();
});

test('customer cannot access event creation', async ({ page }) => {
  // Login as customer
  await loginAs(page, 'customer@example.com', 'password', 'customer');

  // Try to navigate to create event
  await page.goto('/events/create');

  // Verify access denied
  await expect(page.locator('text=Access Denied')).toBeVisible();
});
```

#### Checkout Flow

```typescript
// tests/e2e/checkout.spec.ts
import { test, expect } from '@playwright/test';

test('user can add seat to cart and checkout', async ({ page }) => {
  await loginAs(page, 'customer@example.com', 'password', 'customer');

  // Navigate to event
  await page.goto('/events');
  await page.click('[data-testid="event-card"]:first-child');

  // Select seat
  await page.click('[data-testid="seat-A1"]');

  // Verify seat added to cart
  await expect(page.locator('[data-testid="cart-count"]')).toHaveText('1');

  // Proceed to checkout
  await page.click('[data-testid="checkout-button"]');

  // Verify checkout page
  await expect(page.locator('h1:has-text("Checkout")')).toBeVisible();

  // Complete payment (mocked)
  await page.click('[data-testid="complete-payment"]');

  // Verify success
  await expect(page.locator('text=Purchase Successful')).toBeVisible();
});

test('seat reservation expires after 15 minutes', async ({ page }) => {
  await loginAs(page, 'customer@example.com', 'password', 'customer');

  // Add seat to cart
  await page.goto('/events/test-event-id');
  await page.click('[data-testid="seat-A1"]');

  // Fast-forward time (using mock)
  await page.evaluate(() => {
    const now = Date.now();
    Date.now = () => now + 16 * 60 * 1000; // 16 minutes later
  });

  // Refresh page
  await page.reload();

  // Verify cart is empty
  await expect(page.locator('[data-testid="cart-count"]')).toHaveText('0');
});
```

#### Concurrency Tests

```typescript
// tests/e2e/concurrency.spec.ts
import { test, expect } from '@playwright/test';

test('two users cannot purchase the same seat', async () => {
  // Create two browser contexts (two users)
  const browser = await chromium.launch();
  const context1 = await browser.newContext();
  const context2 = await browser.newContext();

  const page1 = await context1.newPage();
  const page2 = await context2.newPage();

  // Both users login
  await loginAs(page1, 'user1@example.com', 'password', 'customer');
  await loginAs(page2, 'user2@example.com', 'password', 'customer');

  // Both navigate to same event
  await page1.goto('/events/test-event-id');
  await page2.goto('/events/test-event-id');

  // Both try to select the same seat
  const seatSelector = '[data-testid="seat-A1"]';

  await Promise.all([
    page1.click(seatSelector),
    page2.click(seatSelector),
  ]);

  // One should succeed, one should fail
  const cart1 = await page1.locator('[data-testid="cart-count"]').textContent();
  const cart2 = await page2.locator('[data-testid="cart-count"]').textContent();

  const totalSeats = parseInt(cart1!) + parseInt(cart2!);
  expect(totalSeats).toBe(1); // Only one user got the seat

  await browser.close();
});
```

#### Event State Transitions

```typescript
// tests/e2e/events.spec.ts
import { test, expect } from '@playwright/test';

test('event transitions from selling_tickets to on_going automatically', async ({ page }) => {
  await loginAs(page, 'organizer@example.com', 'password', 'organizer_admin');

  // Create event starting in 1 minute
  await createTestEvent(page, {
    startTime: Date.now() + 60000,
    endTime: Date.now() + 120000,
  });

  // Verify initial state
  await expect(page.locator('[data-testid="event-state"]')).toHaveText('selling_tickets');

  // Fast-forward time (mock or wait)
  await page.waitForTimeout(61000);

  // Refresh and verify state changed
  await page.reload();
  await expect(page.locator('[data-testid="event-state"]')).toHaveText('on_going');
});
```

## Unit & Integration Testing with Vitest

### Setup

Install Vitest:

```bash
pnpm add -D -w vitest
```

### Configuration

Create `vitest.config.ts` in the root:

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
  },
});
```

### Running Unit Tests

```bash
# Run all unit tests
pnpm test

# Run tests in watch mode
pnpm test --watch

# Run tests with coverage
pnpm test --coverage
```

### Convex Function Tests

#### Testing Mutations

```typescript
// apps/convex/tests/mutations/tickets.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ConvexTestingHelper } from 'convex-helpers/testing';
import { api } from '../convex/_generated/api';

describe('Ticket Mutations', () => {
  let t: ConvexTestingHelper;

  beforeEach(async () => {
    t = new ConvexTestingHelper();
    await t.run(async (ctx) => {
      // Seed test data
      await seedTestData(ctx);
    });
  });

  it('should add seat to cart successfully', async () => {
    const result = await t.mutation(api.mutations.tickets.addToCart, {
      eventId: 'test-event-id',
      seatId: 'test-seat-id',
    });

    expect(result.cartId).toBeDefined();
    expect(result.expiresAt).toBeGreaterThan(Date.now());
  });

  it('should prevent double booking same seat', async () => {
    // First user books seat
    await t.mutation(api.mutations.tickets.addToCart, {
      eventId: 'test-event-id',
      seatId: 'test-seat-id',
    });

    // Second user tries to book same seat
    await expect(
      t.mutation(api.mutations.tickets.addToCart, {
        eventId: 'test-event-id',
        seatId: 'test-seat-id',
      })
    ).rejects.toThrow('Seat already reserved or sold');
  });

  it('should atomically checkout multiple seats', async () => {
    // Add multiple seats to cart
    const cart1 = await t.mutation(api.mutations.tickets.addToCart, {
      eventId: 'test-event-id',
      seatId: 'seat-1',
    });

    const cart2 = await t.mutation(api.mutations.tickets.addToCart, {
      eventId: 'test-event-id',
      seatId: 'seat-2',
    });

    // Checkout
    const result = await t.mutation(api.mutations.tickets.checkout, {
      cartIds: [cart1.cartId, cart2.cartId],
    });

    expect(result.ticketIds).toHaveLength(2);
    expect(result.checkoutSessionId).toBeDefined();
  });
});
```

#### Testing Queries

```typescript
// apps/convex/tests/queries/events.test.ts
import { describe, it, expect } from 'vitest';

describe('Event Queries', () => {
  it('should return upcoming events', async () => {
    const t = new ConvexTestingHelper();

    const events = await t.query(api.queries.events.getUpcomingEvents, {});

    expect(events).toBeInstanceOf(Array);
    events.forEach(event => {
      expect(event.state).toBe('selling_tickets');
      expect(event.startTime).toBeGreaterThan(Date.now());
    });
  });

  it('should return available seats for event', async () => {
    const t = new ConvexTestingHelper();

    const seats = await t.query(api.queries.events.getAvailableSeats, {
      eventId: 'test-event-id',
    });

    expect(seats).toBeInstanceOf(Array);
    seats.forEach(seat => {
      expect(seat).toHaveProperty('isAvailable');
      expect(seat).toHaveProperty('pricing');
    });
  });
});
```

### Testing Shared Types

```typescript
// packages/types/tests/permissions.test.ts
import { describe, it, expect } from 'vitest';
import {
  hasPermission,
  canTransitionTicket,
  canTransitionEvent,
} from '../index';

describe('RBAC Permissions', () => {
  it('super_admin has all permissions', () => {
    expect(hasPermission('super_admin', 'create_events')).toBe(true);
    expect(hasPermission('super_admin', 'delete_events')).toBe(true);
  });

  it('customer can purchase but not create events', () => {
    expect(hasPermission('customer', 'purchase_tickets')).toBe(true);
    expect(hasPermission('customer', 'create_events')).toBe(false);
  });
});

describe('State Transitions', () => {
  it('allows valid ticket state transitions', () => {
    expect(canTransitionTicket('in_cart', 'checking_out')).toBe(true);
    expect(canTransitionTicket('checking_out', 'paid')).toBe(true);
    expect(canTransitionTicket('paid', 'used')).toBe(true);
  });

  it('prevents invalid ticket state transitions', () => {
    expect(canTransitionTicket('in_cart', 'used')).toBe(false);
    expect(canTransitionTicket('used', 'paid')).toBe(false);
  });

  it('allows valid event state transitions', () => {
    expect(canTransitionEvent('upcoming', 'selling_tickets')).toBe(true);
    expect(canTransitionEvent('selling_tickets', 'sold_out')).toBe(true);
  });

  it('prevents invalid event state transitions', () => {
    expect(canTransitionEvent('upcoming', 'done')).toBe(false);
    expect(canTransitionEvent('done', 'upcoming')).toBe(false);
  });
});
```

## Test Data Management

### Seeding Test Data

Create a seed script for tests:

```typescript
// apps/convex/tests/helpers/seed.ts
export async function seedTestData(ctx: any) {
  // Create test organizer
  const organizerId = await ctx.db.insert('organizers', {
    name: 'Test Organizer',
    contactEmail: 'test@organizer.com',
    isActive: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  // Create test venue
  const venueId = await ctx.db.insert('venues', {
    name: 'Test Venue',
    address: '123 Test St',
    city: 'Test City',
    country: 'Test Country',
    capacity: 1000,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });

  // Create seat types
  const seatTypeId = await ctx.db.insert('seatTypes', {
    venueId,
    name: 'General Admission',
    position: 1,
  });

  // Create seats
  for (let i = 1; i <= 100; i++) {
    await ctx.db.insert('seats', {
      venueId,
      seatTypeId,
      seatNumber: `A${i}`,
      row: 'A',
      section: 'Main',
      isActive: true,
    });
  }

  return { organizerId, venueId, seatTypeId };
}
```

### Cleaning Up Test Data

```typescript
export async function cleanupTestData(ctx: any) {
  // Delete all test data
  const tables = ['tickets', 'carts', 'events', 'seats', 'seatTypes', 'venues', 'organizers'];

  for (const table of tables) {
    const records = await ctx.db.query(table).collect();
    for (const record of records) {
      await ctx.db.delete(record._id);
    }
  }
}
```

## Continuous Integration

### GitHub Actions Example

```yaml
# .github/workflows/test.yml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'

      - name: Install pnpm
        run: npm install -g pnpm

      - name: Install dependencies
        run: pnpm install

      - name: Run unit tests
        run: pnpm test

      - name: Run E2E tests
        run: pnpm test:e2e
        env:
          NEXT_PUBLIC_CONVEX_URL: ${{ secrets.CONVEX_URL }}
```

## Coverage Goals

Target coverage:
- **Mutations**: 90%+ (critical paths)
- **Queries**: 80%+
- **Shared Types**: 100%
- **E2E Critical Flows**: 100% (auth, checkout, payment)

## Troubleshooting

### Tests Fail Intermittently

- Ensure tests run sequentially (`workers: 1` in Playwright config)
- Add explicit waits for real-time updates
- Clean up test data between runs

### Convex Connection Issues

- Verify `NEXT_PUBLIC_CONVEX_URL` is set
- Ensure Convex dev server is running
- Check network requests in test output

### Timeout Errors

- Increase timeout for slow operations:
  ```typescript
  test('slow test', async ({ page }) => {
    test.setTimeout(60000); // 60 seconds
    // ...
  });
  ```

## Next Steps

- Add visual regression testing with Percy/Chromatic
- Implement load testing with k6
- Add mutation testing with Stryker
- Set up test coverage reporting in CI

## Resources

- [Playwright Documentation](https://playwright.dev)
- [Vitest Documentation](https://vitest.dev)
- [Convex Testing Guide](https://docs.convex.dev/testing)
