# Installation Guide

This guide will walk you through setting up the Ticket Platform POC on your local machine.

## Prerequisites

Ensure you have the following installed on your system:

- **Node.js**: v20.0.0 or higher
- **pnpm**: v10.0.0 or higher
- **Git**: For version control

### Installing pnpm

If you don't have pnpm installed:

```bash
npm install -g pnpm
```

## Initial Setup

### 1. Clone the Repository

```bash
git clone https://github.com/iamgerwin/convex-next-ticket-platform-poc.git
cd convex-next-ticket-platform-poc
```

### 2. Install Dependencies

Install all dependencies across the monorepo:

```bash
pnpm install
```

This will install dependencies for:
- Root workspace
- `apps/frontend` (Next.js application)
- `apps/convex` (Convex backend)
- `packages/types` (Shared TypeScript types)

## Convex Backend Setup

### 1. Install Convex CLI

```bash
pnpm add -g convex
```

### 2. Create Convex Project

Navigate to the Convex app directory:

```bash
cd apps/convex
```

Initialize your Convex project:

```bash
convex dev
```

This command will:
- Create a new Convex project (if you don't have one)
- Provide you with a deployment URL
- Start the Convex dev server
- Generate the `convex/_generated` directory

### 3. Configure Convex Environment

The `convex dev` command will create a `.env.local` file. Keep this terminal running as it watches for changes.

**⚠️ Important**: Copy the `CONVEX_URL` from the output - you'll need it for the frontend.

## Frontend Setup

### 1. Configure Environment Variables

Navigate to the frontend directory:

```bash
cd apps/frontend
```

Create a `.env.local` file based on the example:

```bash
cp .env.local.example .env.local
```

Edit `.env.local` and add your Convex URL:

```env
NEXT_PUBLIC_CONVEX_URL=https://your-deployment-name.convex.cloud
CONVEX_DEPLOYMENT=your-deployment-name
```

### 2. Required Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `NEXT_PUBLIC_CONVEX_URL` | Your Convex deployment URL | Yes |
| `CONVEX_DEPLOYMENT` | Your Convex deployment name | Yes |

## Running the Development Environment

### Option 1: Run All Services (Recommended)

From the root directory:

```bash
pnpm dev
```

This will start:
- Convex backend (watching for changes)
- Next.js frontend (http://localhost:3000)

### Option 2: Run Services Individually

**Terminal 1 - Convex Backend:**
```bash
cd apps/convex
pnpm dev
```

**Terminal 2 - Next.js Frontend:**
```bash
cd apps/frontend
pnpm dev
```

## Database Seeding (Optional)

To seed the database with sample data:

### 1. Create Seed Script

Create a file `apps/convex/convex/seed.ts`:

```typescript
import { mutation } from "./_generated/server";

export const seedData = mutation({
  handler: async (ctx) => {
    // Add your seed data here
  },
});
```

### 2. Run Seed Script

```bash
cd apps/convex
npx convex run seed:seedData
```

## Troubleshooting

### Port Already in Use

If port 3000 is already in use, you can specify a different port:

```bash
cd apps/frontend
pnpm dev -- -p 3001
```

### Convex Connection Issues

If the frontend can't connect to Convex:

1. Verify `NEXT_PUBLIC_CONVEX_URL` in `.env.local`
2. Ensure Convex dev server is running
3. Check browser console for errors
4. Restart both servers

### TypeScript Errors

If you encounter TypeScript errors:

```bash
# From root directory
pnpm -r build

# Or build specific package
cd packages/types
pnpm build
```

### Clearing Convex Cache

If you need to clear Convex's local cache:

```bash
cd apps/convex
rm -rf .convex
convex dev
```

**⚠️ Warning**: This will reset your local development database.

### Module Resolution Issues

If you see module resolution errors with `@ticket-platform/types`:

```bash
# From root directory
pnpm install
```

Ensure your IDE/editor is using the workspace TypeScript version.

## Production Build

### Build All Packages

```bash
pnpm build
```

### Build Individual Packages

**Frontend:**
```bash
cd apps/frontend
pnpm build
```

**Convex:**
```bash
cd apps/convex
convex deploy
```

## Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed deployment instructions to Vercel (frontend) and Convex Cloud (backend).

## Next Steps

- Read [README.md](./README.md) for architecture overview
- Check [TESTING.md](./TESTING.md) for testing guidelines
- Review [docs/diagrams.md](./docs/diagrams.md) for system diagrams

## Support

For issues or questions:
- Check the [GitHub Issues](https://github.com/iamgerwin/convex-next-ticket-platform-poc/issues)
- Review Convex documentation: https://docs.convex.dev
- Review Next.js documentation: https://nextjs.org/docs
