export const MAX_WEBHOOK_ATTEMPTS = 6;

const RETRY_DELAYS_MS = [30_000, 120_000, 600_000, 1_800_000, 7_200_000];

export function webhookRetryDelayMs(failedAttempt: number) {
  const index = Math.min(Math.max(failedAttempt - 1, 0), RETRY_DELAYS_MS.length - 1);
  return RETRY_DELAYS_MS[index];
}

export function isRetryableWebhookStatus(status: number) {
  return status >= 500 || status === 408 || status === 429;
}
