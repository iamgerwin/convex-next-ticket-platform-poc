# Deployment Guide

This guide covers deploying the Ticket Platform POC to production.

## Overview

The application consists of two deployable components:
- **Frontend**: Next.js app → Vercel
- **Backend**: Convex functions → Convex Cloud

## Prerequisites

- GitHub repository set up
- Vercel account (https://vercel.com)
- Convex account (https://convex.dev)
- Production-ready `.env` variables

## Backend Deployment (Convex)

### 1. Login to Convex

```bash
npx convex login
```

### 2. Deploy to Convex Cloud

Navigate to the Convex app directory:

```bash
cd apps/convex
```

Deploy to production:

```bash
convex deploy --prod
```

This will:
- Create a production deployment
- Upload all functions
- Set up cron jobs
- Generate a production URL

### 3. Note Production URL

Save the production Convex URL - you'll need it for the frontend:

```
https://your-deployment.convex.cloud
```

### 4. Configure Production Environment Variables

If you need environment variables in Convex (for integrations):

```bash
convex env set STRIPE_SECRET_KEY your_stripe_key --prod
```

### 5. Verify Deployment

Check the Convex dashboard:
- Navigate to https://dashboard.convex.dev
- Verify all functions are deployed
- Check cron jobs are scheduled
- Review function logs

## Frontend Deployment (Vercel)

### Option 1: Deploy via Vercel Dashboard (Recommended)

1. **Connect Repository**
   - Go to https://vercel.com/new
   - Import your GitHub repository
   - Select `apps/frontend` as the root directory

2. **Configure Build Settings**
   - Framework Preset: Next.js
   - Build Command: `cd ../.. && pnpm build --filter=frontend`
   - Output Directory: `.next`
   - Install Command: `pnpm install`
   - Root Directory: `apps/frontend`

3. **Set Environment Variables**
   Add the following in Vercel dashboard → Settings → Environment Variables:

   ```
   NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
   CONVEX_DEPLOYMENT=your-deployment-name
   ```

4. **Deploy**
   - Click "Deploy"
   - Wait for build to complete

### Option 2: Deploy via Vercel CLI

1. **Install Vercel CLI**

```bash
npm i -g vercel
```

2. **Login to Vercel**

```bash
vercel login
```

3. **Deploy**

```bash
cd apps/frontend
vercel
```

Follow the prompts:
- Set up and deploy: Y
- Which scope: (select your account)
- Link to existing project: N (first time)
- What's your project's name: convex-next-ticket-platform-poc
- In which directory is your code located: ./

4. **Set Environment Variables**

```bash
vercel env add NEXT_PUBLIC_CONVEX_URL production
# Paste your Convex URL

vercel env add CONVEX_DEPLOYMENT production
# Paste your Convex deployment name
```

5. **Deploy to Production**

```bash
vercel --prod
```

## Post-Deployment

### 1. Verify Frontend Connection

Visit your Vercel URL and check:
- Application loads without errors
- Real-time features work (seat selection)
- Authentication flows work
- Check browser console for errors

### 2. Test Critical Flows

- [ ] User sign up and login
- [ ] Event listing displays
- [ ] Seat selection adds to cart
- [ ] Cart expiry timer works
- [ ] Checkout completes successfully
- [ ] Event state transitions occur

### 3. Monitor Logs

**Convex Logs:**
```bash
cd apps/convex
convex logs --prod
```

**Vercel Logs:**
- Visit Vercel dashboard
- Go to Deployments → Latest deployment → Function logs

### 4. Set Up Custom Domain (Optional)

**Vercel:**
1. Go to Vercel dashboard → Settings → Domains
2. Add your custom domain
3. Configure DNS records as instructed

**Update CORS if needed:**
```typescript
// apps/convex/convex/http.ts
http.route({
  path: "/api/*",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    // Add CORS headers
    return new Response(JSON.stringify(data), {
      headers: {
        "Access-Control-Allow-Origin": "https://yourdomain.com",
        "Content-Type": "application/json",
      },
    });
  }),
});
```

## Environment Variables Reference

### Frontend (.env.local → Vercel Environment Variables)

| Variable | Description | Example |
|----------|-------------|---------|
| `NEXT_PUBLIC_CONVEX_URL` | Convex deployment URL | `https://xyz.convex.cloud` |
| `CONVEX_DEPLOYMENT` | Convex deployment name | `xyz` |

### Backend (Convex Environment Variables)

No environment variables required for base POC. Add as needed for integrations:

| Variable | Description | Example |
|----------|-------------|---------|
| `STRIPE_SECRET_KEY` | Stripe payment key | `sk_live_...` |
| `SENDGRID_API_KEY` | Email service key | `SG.xxx` |

## Rollback Procedures

### Rollback Convex Deployment

Convex doesn't support direct rollback, but you can:

1. **Revert code changes:**
   ```bash
   git revert <commit-hash>
   convex deploy --prod
   ```

2. **Restore database snapshot** (if needed):
   - Contact Convex support
   - They can restore from automatic backups

### Rollback Vercel Deployment

1. **Via Dashboard:**
   - Go to Deployments
   - Find previous working deployment
   - Click "Promote to Production"

2. **Via CLI:**
   ```bash
   vercel rollback <deployment-url>
   ```

## Scaling Considerations

### Convex

- Auto-scales based on usage
- No configuration needed for POC
- Monitor usage in Convex dashboard

### Vercel

- Auto-scales by default
- Consider upgrading plan for:
  - Higher concurrent requests
  - Longer function execution times
  - More build minutes

## CI/CD Pipeline (GitHub Actions)

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy

on:
  push:
    branches:
      - main

jobs:
  deploy:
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

      - name: Deploy to Convex
        run: |
          cd apps/convex
          npx convex deploy --prod
        env:
          CONVEX_DEPLOY_KEY: ${{ secrets.CONVEX_DEPLOY_KEY }}

      - name: Deploy to Vercel
        run: |
          cd apps/frontend
          vercel --prod --token=${{ secrets.VERCEL_TOKEN }}
        env:
          VERCEL_ORG_ID: ${{ secrets.VERCEL_ORG_ID }}
          VERCEL_PROJECT_ID: ${{ secrets.VERCEL_PROJECT_ID }}
```

### Required Secrets

Add these to GitHub repository secrets:

- `CONVEX_DEPLOY_KEY`: From Convex dashboard → Settings → Deploy Keys
- `VERCEL_TOKEN`: From Vercel dashboard → Settings → Tokens
- `VERCEL_ORG_ID`: Run `vercel --json` locally to get
- `VERCEL_PROJECT_ID`: Run `vercel --json` locally to get

## Monitoring & Alerts

### Convex Monitoring

- Function execution times
- Error rates
- Database queries
- Cron job runs

Access at: https://dashboard.convex.dev

### Vercel Monitoring

- Build times
- Function invocations
- Error rates
- Web Vitals

Access at: https://vercel.com/dashboard/analytics

### Set Up Alerts

**Convex:**
- Configure email alerts in Convex dashboard
- Set thresholds for error rates

**Vercel:**
- Enable deployment notifications
- Set up Slack/Discord webhooks

## Troubleshooting

### Frontend can't connect to Convex

**Check:**
1. `NEXT_PUBLIC_CONVEX_URL` is correctly set in Vercel
2. Convex deployment is production (not dev)
3. Browser console for CORS errors

**Fix:**
```bash
# Verify Convex URL
cd apps/convex
convex deploy --prod --show-url

# Update Vercel environment variable
vercel env add NEXT_PUBLIC_CONVEX_URL production
```

### Build fails on Vercel

**Common issues:**
1. TypeScript errors
2. Missing dependencies
3. Wrong root directory

**Fix:**
```bash
# Test build locally
cd apps/frontend
pnpm build

# If successful, push to trigger new deployment
git commit --allow-empty -m "Trigger rebuild"
git push
```

### Convex functions failing

**Check:**
1. Convex logs: `convex logs --prod`
2. Database schema changes
3. Environment variables

**Fix:**
```bash
# Redeploy with fresh schema
cd apps/convex
convex deploy --prod --force
```

## Security Checklist

Before going live:

- [ ] Remove all console.log statements
- [ ] Enable HTTPS only (Vercel does this by default)
- [ ] Set secure authentication flows
- [ ] Rate limit sensitive endpoints
- [ ] Validate all user inputs
- [ ] Review RBAC permissions
- [ ] Set up error monitoring
- [ ] Enable audit logging
- [ ] Configure CSP headers
- [ ] Review API keys and secrets

## Cost Estimates

### Convex (Free Tier)
- 1M function calls/month
- 1 GB database storage
- 10 GB bandwidth

Upgrade: ~$25/month for additional capacity

### Vercel (Hobby - Free)
- Unlimited websites
- 100 GB bandwidth/month
- 6000 build minutes/month

Upgrade: Pro at $20/month for team features

## Support

- Convex: https://convex.dev/community
- Vercel: https://vercel.com/support
- Repository issues: https://github.com/iamgerwin/convex-next-ticket-platform-poc/issues
