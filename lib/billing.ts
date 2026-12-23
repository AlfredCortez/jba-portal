type Bill = { amount_cents: number; status: string };

export const isCredit = (bill: Bill) => bill.amount_cents < 0;

// Credits that haven't been used yet. This is a negative number, or 0.
export const openCredit = (bills: Bill[]) =>
  bills.filter((b) => b.status === "sent" && isCredit(b)).reduce((sum, b) => sum + b.amount_cents, 0);

// What's owed right now. Negative means JBA owes the customer.
export const balance = (bills: Bill[]) => bills.filter((b) => b.status === "sent").reduce((sum, b) => sum + b.amount_cents, 0);

// People type "$1,250.50"; we store 125050. Returns null if it isn't an amount.
export function centsFrom(typed: string): number | null {
  const clean = typed.replace(/[$,\s]/g, "").replace(/^[−–]/, "-");
  if (!/^-?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(clean)) return null;
  const cents = Math.round(Number(clean) * 100);
  return cents === 0 ? 0 : cents; // never "-0"
}
