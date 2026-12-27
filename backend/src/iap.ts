import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Environment, SignedDataVerifier, VerificationException } from "@apple/app-store-server-library";
import { config } from "./config.js";

export class IapVerificationError extends Error {}

const here = path.dirname(fileURLToPath(import.meta.url));
const appleRootCertificates = [readFileSync(path.join(here, "certs", "AppleRootCA-G3.cer"))];

let verifier: SignedDataVerifier | null = null;
function getVerifier(): SignedDataVerifier {
  if (verifier) return verifier;
  const environment = config.appleIapEnvironment === "Production" ? Environment.PRODUCTION : Environment.SANDBOX;
  // enableOnlineChecks=true: also checks certificate revocation/expiry against the
  // current date, which requires network access to Apple's OCSP responder.
  return (verifier ??= new SignedDataVerifier(appleRootCertificates, true, environment, config.iosBundleId));
}

export type VerifiedTransaction = {
  transactionId: string;
  originalTransactionId: string;
  productId: string;
  /** The UUID the client set as the StoreKit appAccountToken at purchase time. */
  appAccountToken: string | undefined;
  /** Price in cents, as recorded by Apple at the time of purchase. */
  priceCents: number;
  revoked: boolean;
};

/**
 * Cryptographically verifies a StoreKit 2 signed transaction (JWS) against Apple's
 * public keys and decodes it. Throws IapVerificationError if the signature, bundle
 * id, or environment don't check out — never trust a client-reported "I paid".
 */
export async function verifyAppleTransaction(signedTransactionInfo: string): Promise<VerifiedTransaction> {
  let decoded;
  try {
    decoded = await getVerifier().verifyAndDecodeTransaction(signedTransactionInfo);
  } catch (e) {
    if (e instanceof VerificationException) {
      throw new IapVerificationError(`Could not verify the purchase with Apple (${e.status})`);
    }
    throw e;
  }
  if (!decoded.transactionId || !decoded.originalTransactionId || !decoded.productId) {
    throw new IapVerificationError("The verified transaction is missing required fields");
  }
  return {
    transactionId: decoded.transactionId,
    originalTransactionId: decoded.originalTransactionId,
    productId: decoded.productId,
    appAccountToken: decoded.appAccountToken,
    // Apple's `price` is the price multiplied by 1000 (e.g. $1.99 -> 1990); we store cents.
    priceCents: decoded.price != null ? Math.round(decoded.price / 10) : 0,
    revoked: decoded.revocationDate != null,
  };
}
