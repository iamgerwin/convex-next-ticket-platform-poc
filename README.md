# Ticket Platform POC

A real-time ticket-buying platform for concerts built with Convex and Next.js 15. This proof-of-concept demonstrates real-time seat selection, atomic checkout transactions, role-based access control, and automated event management.

## 🎯 Overview

This platform enables:
- **Real-time seat selection** with live availability updates
- **Atomic ticket purchases** preventing overselling
- **Multi-role access control** (6 user types with granular permissions)
- **Automated event state management** via cron jobs
- **Cart reservations** with 15-minute expiry
- **Type-safe monorepo** with shared contracts

## 🧱 Tech Stack

| Layer | Technology |
|-------|------------|
| **Backend** | Convex (BaaS with real-time queries) |
| **Frontend** | Next.js 15+ (App Router, React Server Components) |
| **UI Framework** | SmoothUI + Tailwind CSS |
| **Language** | TypeScript |
| **Package Manager** | pnpm (workspace monorepo) |
| **Auth** | Convex Auth |
| **Testing** | Playwright (E2E), Vitest (Unit) |

## 🗂️ Repository Structure

```
convex-next-ticket-platform-poc/
├── apps/
│   ├── frontend/          # Next.js 15 application
│   │   ├── app/           # App router pages
│   │   ├── components/    # React components
│   │   ├── lib/           # Client utilities
│   │   └── convex.ts      # Convex API imports (client-safe)
│   │
│   └── convex/            # Convex backend
│       ├── convex/
│       │   ├── schema.ts         # Database schema
│       │   ├── auth.ts           # Authentication & RBAC
│       │   ├── mutations/        # Write operations
│       │   ├── queries/          # Read operations
│       │   ├── crons/            # Background jobs
│       │   └── http.ts           # HTTP routes
│       └── convex.json
│
├── packages/
│   └── types/             # Shared TypeScript types & contracts
│       ├── index.ts       # Type definitions
│       └── package.json
│
├── docs/
│   ├── diagrams.md        # Mermaid architecture diagrams
│   └── API.md             # Public API surface (future)
│
├── tests/                 # E2E tests
│
├── pnpm-workspace.yaml    # pnpm workspace config
├── tsconfig.json          # Root TS project references
├── INSTALLATION.md
├── TESTING.md
└── README.md
```

## 🔐 Core Entities

### Database Schema

- **User** - Platform users with role-based permissions
- **Organizer** - Companies organizing events
- **Venue** - Physical locations with seat layouts
- **SeatType** - Categories of seats (VIP, General, etc.)
- **Seat** - Individual seats in a venue
- **Event** - Concerts/shows with state management
- **EventPricing** - Pricing per seat type per event
- **Ticket** - Purchased tickets with state tracking
- **Cart** - Temporary seat reservations

### User Roles

| Role | Permissions |
|------|-------------|
| `super_admin` | Full platform access |
| `moderator` | View all tickets, refunds, cancel events |
| `organizer_admin` | Manage organizer, create/update events |
| `organizer_staff` | Update events, scan tickets |
| `seller` | View events, purchase tickets |
| `customer` | View events, purchase tickets |

See [packages/types/index.ts](./packages/types/index.ts) for full RBAC implementation.

## 🔄 State Machines

### Ticket States

```
in_cart → checking_out → paid → used
                ↓           ↓
            cancelled   refunded
```

### Event States

```
upcoming → selling_tickets → sold_out → on_going → done
    ↓              ↓            ↓
postponed      postponed    postponed
    ↓              ↓            ↓
cancelled      cancelled    cancelled
```

See [docs/diagrams.md](./docs/diagrams.md) for detailed state diagrams.

## ⚡ Real-Time Features

### Live Seat Availability

Uses Convex's reactive queries to push updates to all connected clients when:
- A user adds a seat to cart
- A seat is purchased
- A cart reservation expires

### Atomic Checkout

The checkout process uses Convex transactions to ensure:
1. All seats are available
2. Cart items haven't expired
3. Tickets are created atomically
4. Cart is cleared
5. Inventory is updated

If any step fails, the entire transaction rolls back.

## 🏗️ Architecture Highlights

### Type Safety

- **Shared types** in `@ticket-platform/types` used by both frontend and backend
- **TypeScript project references** for fast incremental builds
- **Convex-generated types** for API calls
- **No server imports in frontend** - maintains clean boundaries

### Monorepo Benefits

- Single source of truth for types
- Atomic commits across frontend/backend
- Shared linting and formatting rules
- Co-located documentation

### Convex Backend

- **Real-time queries** - Automatic subscriptions with live updates
- **Atomic mutations** - ACID transactions prevent race conditions
- **Cron jobs** - Automated event state transitions
- **Built-in auth** - Secure authentication with role enforcement

## 🚀 Quick Start

### Prerequisites

- Node.js ≥ 20.0.0
- pnpm ≥ 10.0.0

### Installation

```bash
# Clone repository
git clone https://github.com/iamgerwin/convex-next-ticket-platform-poc.git
cd convex-next-ticket-platform-poc

# Install dependencies
pnpm install

# Start Convex dev server
cd apps/convex
convex dev
# Copy the CONVEX_URL from output

# Configure frontend (in another terminal)
cd apps/frontend
cp .env.local.example .env.local
# Add your CONVEX_URL to .env.local

# Start all services
cd ../..
pnpm dev
```

Visit http://localhost:3000

See [INSTALLATION.md](./INSTALLATION.md) for detailed setup instructions.

## 📚 Documentation

- [Installation Guide](./INSTALLATION.md) - Setup and configuration
- [Testing Guide](./TESTING.md) - E2E and unit testing
- [Architecture Diagrams](./docs/diagrams.md) - ERD, sequence, and state diagrams
- [Shared Types](./packages/types/index.ts) - Type definitions and RBAC

## 🧪 Testing

### E2E Tests (Playwright)

```bash
pnpm test:e2e
```

Covers:
- User authentication flows
- Seat selection and cart management
- Checkout concurrency (race conditions)
- Event state transitions
- Role-based access control

### Unit Tests (Vitest)

```bash
pnpm test
```

See [TESTING.md](./TESTING.md) for details.

## 📦 Deployment

### Frontend (Vercel)

```bash
cd apps/frontend
vercel
```

Set environment variables in Vercel dashboard:
- `NEXT_PUBLIC_CONVEX_URL`
- `CONVEX_DEPLOYMENT`

### Backend (Convex)

```bash
cd apps/convex
convex deploy --prod
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for comprehensive deployment guide with CI/CD setup.

## 🛠️ Development

### Available Commands

```bash
# Root level
pnpm dev              # Start all services
pnpm build            # Build all packages
pnpm lint             # Lint all packages
pnpm format           # Format code with Prettier
pnpm test             # Run all tests

# Frontend
cd apps/frontend
pnpm dev              # Start Next.js dev server
pnpm build            # Build for production
pnpm lint             # Lint frontend code

# Backend
cd apps/convex
pnpm dev              # Start Convex dev server
pnpm deploy           # Deploy to production
```

### Import Boundaries

**✅ Allowed:**
```typescript
// Frontend importing shared types
import { UserType, EventState } from "@ticket-platform/types";

// Frontend importing generated Convex API
import { api } from "@/convex";
```

**❌ Forbidden:**
```typescript
// Frontend importing Convex server code
import { mutation } from "convex/server"; // DON'T DO THIS
```

Enforce with ESLint rules (see [.eslintrc.json](./.eslintrc.json)).

## 🤝 Contributing

### Commit Convention

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add real-time seat availability
fix: prevent double booking race condition
docs: update installation guide
refactor: simplify checkout flow
test: add concurrency tests for cart
chore: update dependencies
```

### Pre-commit Hooks

Husky runs:
- `pnpm lint` - ESLint check
- `pnpm format:check` - Prettier check
- TypeScript compilation check

## 🔒 Security

- No server-side code exposed to frontend
- Role-based access control on all mutations
- Input validation via Convex validators
- Atomic transactions prevent race conditions
- Cart expiry prevents indefinite seat holds

## ⚠️ Known Limitations (POC)

- No payment processing integration
- Limited error handling in frontend
- Basic UI without production polish
- No email notifications
- Cart cleanup relies on cron (not instant)

## 📈 Future Enhancements

- [ ] Payment gateway integration (Stripe)
- [ ] Email notifications (ticket confirmations)
- [ ] QR code generation for tickets
- [ ] Mobile app (React Native)
- [ ] Analytics dashboard for organizers
- [ ] Ticket transfer functionality
- [ ] Waitlist for sold-out events

## 📄 License

MIT

## 👤 Author

Built by [@iamgerwin](https://github.com/iamgerwin)

## 🙏 Acknowledgments

- [Convex](https://convex.dev) - Backend-as-a-Service
- [Next.js](https://nextjs.org) - React framework
- [SmoothUI](https://smoothui.dev) - UI components
