// amounts are Decimal in the DB; display only
export function formatMoney(amount: number, currency: string | null) {
  if (!currency) return amount.toLocaleString("en");
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("en")}`;
  }
}
