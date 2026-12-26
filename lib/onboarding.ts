export const ACCOUNT_PREF_KEY = "mandate-account-v1";
export const ONBOARDING_KEY = "mandate-onboarding-v1";

export type AccountChoice = "demo" | "wallet";

export interface OnboardingRecord {
  version: 1;
  choice?: AccountChoice;
  completedAt?: string;
  dismissedAt?: string;
}

function storageAvailable() {
  return (
    typeof window !== "undefined" &&
    typeof window.localStorage !== "undefined"
  );
}

export function readAccountChoice(): AccountChoice | null {
  if (!storageAvailable()) return null;
  try {
    const value = window.localStorage.getItem(ACCOUNT_PREF_KEY);
    return value === "demo" || value === "wallet" ? value : null;
  } catch {
    return null;
  }
}

export function writeAccountChoice(choice: AccountChoice) {
  if (!storageAvailable()) return;
  try {
    window.localStorage.setItem(ACCOUNT_PREF_KEY, choice);
  } catch {
    // Persistence is best-effort; the current session still switches account.
  }
}

export function readOnboardingRecord(): OnboardingRecord | null {
  if (!storageAvailable()) return null;
  try {
    const raw = window.localStorage.getItem(ONBOARDING_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Partial<OnboardingRecord>;
    if (record.version !== 1) return null;
    return {
      version: 1,
      choice:
        record.choice === "demo" || record.choice === "wallet"
          ? record.choice
          : undefined,
      completedAt:
        typeof record.completedAt === "string" ? record.completedAt : undefined,
      dismissedAt:
        typeof record.dismissedAt === "string" ? record.dismissedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function writeOnboardingRecord(record: OnboardingRecord) {
  if (!storageAvailable()) return;
  try {
    window.localStorage.setItem(ONBOARDING_KEY, JSON.stringify(record));
  } catch {
    // Persistence is best-effort; the walkthrough still closes cleanly.
  }
}
