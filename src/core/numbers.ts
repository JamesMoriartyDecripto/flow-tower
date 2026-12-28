const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd4 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 4, maximumFractionDigits: 4 });
const whole = new Intl.NumberFormat('en-US');

/**
 * A dollar amount for people to read: two decimals with a comma between thousands ("$1.05", "$1,234.50"),
 * or four decimals under 0.1 so a small cost is not shown as "$0.00" ("$0.0136"). Zero is "$0.00".
 */
export function dollars(n: number): string {
  const small = n > 0 && Number(n.toFixed(4)) < 0.1;
  return small ? usd4.format(n) : usd2.format(n);
}

/** A whole count for people to read, with a comma between thousands ("12,345"), the same on every machine. */
export function count(n: number): string {
  return whole.format(n);
}
