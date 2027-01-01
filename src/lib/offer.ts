/** The New Year offer shown on the public site. It hides itself once the deadline passes. */
export const OFFER_ENDS = Date.parse("2027-01-05T23:59:59+05:30");
export const offerLive = (now = Date.now()) => now <= OFFER_ENDS;
