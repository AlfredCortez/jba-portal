// The 8 steps, in order, with the words people see.
export const stages = [
  { id: "quote_sent", label: "Quote sent" },
  { id: "approved", label: "Approved" },
  { id: "deposit_paid", label: "Deposit paid" },
  { id: "measured", label: "Measured" },
  { id: "ordered", label: "Ordered" },
  { id: "scheduled", label: "Scheduled" },
  { id: "installed", label: "Installed" },
  { id: "paid_in_full", label: "Paid in full" },
];

export const stageIndex = (id) => stages.findIndex((stage) => stage.id === id);

// Red at the first step, yellow in the middle, green at the last.
// The color wheel runs red (0) → yellow (60) → green (120), so we spread the steps across it.
export function stageColor(index) {
  const hue = Math.round((index / (stages.length - 1)) * 120);
  return `hsl(${hue} 72% 42%)`;
}
