/** Returns the 15-digit IMEI if it passes the Luhn check, else null. */
export function normalizeImei(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (!/^\d{15}$/.test(digits)) return null;
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let n = Number(digits[i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0 ? digits : null;
}
