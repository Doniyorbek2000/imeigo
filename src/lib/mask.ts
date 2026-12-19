/** "998901234567" → "+99890 *** ** 67". */
export function maskPhone(phone12: string): string {
  return `+${phone12.slice(0, 5)} *** ** ${phone12.slice(10)}`;
}

/** "Alisher Valiyev" → "Al***** Va*****": enough for the seller to recognise the sale, not to reach the person. */
export function maskName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length <= 2 ? `${w[0]}*` : `${w.slice(0, 2)}${"*".repeat(Math.min(w.length - 2, 5))}`))
    .join(" ");
}
