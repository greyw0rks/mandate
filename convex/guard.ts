export function assertServerSecret(secret: string | undefined | null) {
  const expected = process.env.MANDATE_CONVEX_SECRET?.trim();
  if (!expected) return;
  const supplied = typeof secret === "string" ? secret : "";
  if (supplied.length !== expected.length) {
    throw new Error("Unauthorized Convex call.");
  }
  let mismatch = 0;
  for (let index = 0; index < expected.length; index += 1) {
    mismatch |= supplied.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  if (mismatch !== 0) throw new Error("Unauthorized Convex call.");
}
