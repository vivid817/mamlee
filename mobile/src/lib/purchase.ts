import { useRef } from "react";
import { useIAP, type Purchase } from "expo-iap";
import { api } from "../api/client";
import type { Recipe } from "../api/types";

export class PurchaseError extends Error {}

type Pending = { intentId: string; resolve: (p: Purchase) => void; reject: (e: Error) => void };

/**
 * Buys a paid recipe via Apple In-App Purchase. Flow:
 * 1. Ask the backend for a purchase intent (a UUID bound to this buyer+recipe,
 *    used as StoreKit's appAccountToken so the signed transaction can later be
 *    tied back to exactly this recipe, not just this price tier, since many
 *    recipes can share the same price tier's Apple product id).
 * 2. Ask StoreKit to buy that recipe's Apple product, passing the intent id,
 *    then wait for useIAP's onPurchaseSuccess/onPurchaseError — requestPurchase's
 *    own return value is just "the dispatched payload", not the outcome.
 * 3. Send the resulting signed transaction (JWS, in purchase.purchaseToken on iOS)
 *    to the backend, which verifies it against Apple directly and unlocks the
 *    recipe if the signature, product, and intent all check out.
 * 4. Tell StoreKit the transaction is finished only after the backend confirms,
 *    so a failed/interrupted verification doesn't silently lose the purchase
 *    (StoreKit keeps it queued and replays it on next app launch otherwise).
 */
export function usePurchaseRecipe() {
  const pending = useRef<Pending | null>(null);

  const { requestPurchase, finishTransaction, connected } = useIAP({
    onPurchaseSuccess: (purchase) => {
      const token = (purchase as any).appAccountToken as string | undefined;
      if (!pending.current || token !== pending.current.intentId) return; // not this purchase
      pending.current.resolve(purchase);
      pending.current = null;
    },
    onPurchaseError: (error) => {
      if (!pending.current) return;
      const message = (error as any)?.code === "E_USER_CANCELLED" ? "Purchase cancelled." : (error?.message ?? "The purchase failed.");
      pending.current.reject(new PurchaseError(message));
      pending.current = null;
    },
  });

  async function purchase(recipeId: string): Promise<Recipe> {
    if (!connected) throw new PurchaseError("Not connected to the App Store. Try again in a moment.");
    const intent = await api.getPurchaseIntent(recipeId);
    if (!intent.appleProductId) {
      throw new PurchaseError("This recipe's price isn't available for purchase right now.");
    }

    const result = new Promise<Purchase>((resolve, reject) => {
      pending.current = { intentId: intent.intentId, resolve, reject };
      setTimeout(() => {
        if (pending.current?.intentId !== intent.intentId) return;
        pending.current = null;
        reject(new PurchaseError("The purchase timed out. Check your purchase history if you were charged."));
      }, 120_000);
    });

    try {
      await requestPurchase({
        request: { apple: { sku: intent.appleProductId, appAccountToken: intent.intentId } },
        type: "in-app",
      });
    } catch (e: any) {
      pending.current = null;
      if (e?.code === "E_USER_CANCELLED") throw new PurchaseError("Purchase cancelled.");
      throw new PurchaseError(e?.message ?? "The purchase could not be started.");
    }

    const purchased = await result;
    const signedTransactionInfo = (purchased as any).purchaseToken as string | undefined;
    if (!signedTransactionInfo) throw new PurchaseError("Apple did not return a completed purchase.");

    const recipe = await api.completePurchase(recipeId, { intentId: intent.intentId, signedTransactionInfo });
    // Only finish the StoreKit transaction once our backend has verified and
    // unlocked the recipe; if this throws, StoreKit keeps it queued to retry.
    await finishTransaction({ purchase: purchased, isConsumable: true });
    return recipe;
  }

  return { purchase };
}
