// Money is stored in cents, so 125000 becomes "$1,250.00".
export const money = (cents) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

// Dates come from the database as "2026-12-21". Noon avoids time zone surprises.
export const day = (date) =>
  date ? new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";

export const STATUS_WORDS = {
  draft: "Draft", sent: "Sent", accepted: "Accepted", declined: "Declined", paid: "Paid", void: "Void",
};

// A job id always looks like this. Anything else can't be a job.
export const isId = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
