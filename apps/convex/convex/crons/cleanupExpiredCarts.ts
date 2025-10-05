import { internalMutation } from "../_generated/server";

/**
 * Internal cron job to clean up expired cart items
 */
export const cleanupExpiredCarts = internalMutation({
  handler: async (ctx) => {
    const now = Date.now();

    // Find all expired cart items
    const expiredCarts = await ctx.db
      .query("carts")
      .filter((q) => q.lt(q.field("expiresAt"), now))
      .collect();

    // Delete expired cart items
    for (const cart of expiredCarts) {
      await ctx.db.delete(cart._id);
    }

    return {
      cleanedUp: expiredCarts.length,
    };
  },
});
