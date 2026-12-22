/**
 * Spreads one payment over the open installments, earliest due first. A buyer who pays two months at once
 * must not see the second one turn overdue: `covered` are paid in full, `partial` is the one it only starts,
 * `extra` is what is left when no installment is open.
 */
export function splitPayment(open: { id: string; amount: number }[], amount: number) {
  const covered: string[] = [];
  let rest = amount;
  for (const row of open) {
    if (rest < row.amount) return { covered, partial: rest > 0 ? { id: row.id, amount: rest } : null, extra: 0 };
    covered.push(row.id);
    rest -= row.amount;
  }
  return { covered, partial: null, extra: rest };
}
