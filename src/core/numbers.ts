const usdFormat = (digits: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits });

/**
 * A dollar amount for people to read: two decimals with a comma between thousands ("$1.05", "$1,234.50"),
 * or four decimals under 0.1 so a small cost is not shown as "$0.00" ("$0.0136"). Zero is "$0.00".
 */
export function dollars(n: number): string {
  const small = n > 0 && Number(n.toFixed(4)) < 0.1;
  return small ? usdFormat(4).format(n) : usdFormat(2).format(n);
}

/** A whole count for people to read, with a comma between thousands ("12,345"), the same on every machine. */
export function count(n: number): string {
  return n.toLocaleString('en-US');
}
