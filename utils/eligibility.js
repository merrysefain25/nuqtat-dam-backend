// Shared donor eligibility rules (56 days between donations).
const DONATION_INTERVAL_DAYS = 56;
const DAY_MS = 24 * 60 * 60 * 1000;

const daysSince = (date, now = new Date()) => {
  if (!date) return null;
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((now.getTime() - d.getTime()) / DAY_MS));
};

// Eligible when there is no donation, or the last one is >= 56 days old.
const isEligibleByDate = (date, now = new Date()) => {
  if (!date) return true;
  const days = daysSince(date, now);
  return days !== null && days >= DONATION_INTERVAL_DAYS;
};

const nextEligibleDate = (date) =>
  date ? new Date(new Date(date).getTime() + DONATION_INTERVAL_DAYS * DAY_MS) : null;

// Mongo filter: donors who are eligible RIGHT NOW, computed from the date
// (so a stale stored eligibilityStatus can never hide a donor).
const eligibleNowFilter = (now = new Date()) => ({
  $or: [
    { lastDonationDate: null },
    { lastDonationDate: { $lte: new Date(now.getTime() - DONATION_INTERVAL_DAYS * DAY_MS) } },
  ],
});

module.exports = { DONATION_INTERVAL_DAYS, daysSince, isEligibleByDate, nextEligibleDate, eligibleNowFilter };
