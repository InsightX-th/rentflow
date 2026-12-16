import { Logger } from "@nestjs/common";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const logger = new Logger("Turnstile");

/**
 * Asks Cloudflare whether the visitor passed. Checked here rather than in Nuxt so
 * that no other route to the API can skip it. Anything unclear counts as a failure;
 * only a development server without a secret goes unchecked.
 */
export const passedTurnstile = async (token: string | undefined): Promise<boolean> => {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (process.env.NODE_ENV !== "production") return true;
    logger.error("TURNSTILE_SECRET_KEY is not set, so every sign-in is refused");
    return false;
  }
  if (!token) return false;
  try {
    const response = await fetch(SITEVERIFY, {
      method: "POST", body: new URLSearchParams({ secret, response: token }), signal: AbortSignal.timeout(8000),
    });
    return ((await response.json()) as { success?: unknown }).success === true;
  } catch (error) {
    logger.error(`Could not reach Turnstile: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
};
