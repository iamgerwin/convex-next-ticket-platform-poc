import { convexAuth } from "@convex-dev/auth/server";
import { Password } from "@convex-dev/auth/providers/Password";
import { DataModel } from "./_generated/dataModel";

export const { auth, signIn, signOut, store } = convexAuth({
  providers: [
    Password({
      profile(params) {
        return {
          email: params.email as string,
          name: params.name as string,
        };
      },
    }),
  ],
});

/**
 * Helper to verify user has required role
 */
export async function requireRole(
  ctx: any,
  allowedRoles: Array<
    | "seller"
    | "customer"
    | "organizer_admin"
    | "organizer_staff"
    | "moderator"
    | "super_admin"
  >
) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Unauthenticated");
  }

  const user = await ctx.db
    .query("users")
    .withIndex("by_email", (q: any) => q.eq("email", identity.email))
    .unique();

  if (!user) {
    throw new Error("User not found");
  }

  if (!allowedRoles.includes(user.userType)) {
    throw new Error(`Access denied. Required roles: ${allowedRoles.join(", ")}`);
  }

  return user;
}

/**
 * Helper to get current authenticated user
 */
export async function getCurrentUser(ctx: any) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    return null;
  }

  const user = await ctx.db
    .query("users")
    .withIndex("by_email", (q: any) => q.eq("email", identity.email))
    .unique();

  return user;
}
