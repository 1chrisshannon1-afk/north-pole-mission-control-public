/** Every tuning number in the game. Nothing else in the repository sets one. */
export const tuning = {
  /**
   * The clock runs December 1 to 24; one simulated day takes this many real seconds at 1x (a
   * round takes the presenter's time on top, as the clock stops while one is open). 23 days at
   * 14 s is 322 s; 5 rounds of 15 to 30 s add 75 to 150 s, so Space to Christmas Eve takes about
   * 6.5 to 8 minutes at 1x (src/content/content.test.ts pins the range).
   */
  firstDay: 1,
  christmasEveDay: 24,
  secondsPerDay: 14,
  /** A reorder arrives this many simulated days later. */
  reorderDelayDays: 2,
  /**
   * The workshop's opening stock of every part, and the level at which stock counts as low.
   *
   * Every toy has the same total on every seed (60 a region, 300 in all), which needs 6600 plastic
   * and at most 2100 of any other part, so 8000 of each leaves the season fed with room for a toy
   * craze (1200 more plastic). The stations are tuned (workshop.ts) to run just ahead of that load,
   * so with no disasters and no actions Readiness ends at 95% or more on every seed, and a disaster
   * left unfixed costs at least 5 points on day 5 (src/gameplay.test.ts pins both).
   */
  startStockPerPart: 8000,
  stockLowThreshold: 50,
  /** Opening world demand per toy and region; each toy has this many times the number of regions in all, and the seed decides how they split over the regions. */
  startWishesPerToyAndRegion: 60,
  /** The most parts one reorder can ask for: more than the season uses of any part but plastic. */
  reorderMaxQuantity: 4000,
  /** A cocoa break lasts this many simulated minutes; the team makes nothing and ends it rested and well. */
  cocoaBreakMinutes: 120,
  /**
   * Overtime (the late shift) lasts this many simulated minutes; a team on it works this much faster
   * and tires this much faster. A late shift has to win back real work: it is two days at 4 times
   * the pace, and at 1.25 times the tiring it costs little of the later season.
   */
  overtimeMinutes: 2880,
  overtimeRateBoost: 4,
  overtimeDrainMultiplier: 1.25,
  /** A working team loses this share of its full energy each simulated day. */
  energyDrainPerDay: 0.04,
  /** Christmas is saved when the sleigh delivers at least this share of all wishes. */
  savedReadinessPercent: 88,
  /** Below the saved line but at or above this share, Christmas is saved just: delivered, with some gifts late. */
  justSavedReadinessPercent: 83,
  /** The Grinch plays a disaster once the chaos slot has been open this long with nobody playing it (the calm before it does not count). */
  grinchQuietSeconds: 20,
  /** Disasters land one at a time, this far apart in real seconds, and no more than this many wait. */
  disasterCooldownSeconds: 8,
  disasterQueueLimit: 5,
  /**
   * Disaster rounds: the fewest taps that fill the meter (a room of 2 can do it) and the taps each
   * phone adds to it (the target is the larger of the two), the seconds the room has to fill it (counted after the takeover),
   * the seconds the "too slow" window lasts, the calm between one round and the next, and the most
   * disasters in one show.
   */
  roundTapTarget: 20,
  roundTapsPerPhone: 12,
  roundSeconds: 20,
  roundTooSlowSeconds: 6,
  roundCalmSeconds: 20,
  roundMaxDisasters: 5,
  /** The share of the paint a glitter shortage takes. */
  glitterLossFraction: 0.88,
  /** The paint a "Rush-order paint" fix brings: more than the season has left to use. */
  glitterRushQuantity: 2000,
  /** While the show runs, a world wish arrives this often, in real seconds. Kept in step with `secondsPerDay`: 3.5 s a wish at 14 s a day is the load 2 s a wish put on 8 s a day. */
  worldWishSeconds: 3.5,
  /** The sleigh takes this long, in real seconds, between one city and the next; each city's ping is its arrival. */
  flightSecondsPerCity: 1.5,
  /** The finale's leaderboard lists this many players. */
  leaderboardSize: 10,
  /** Per phone. */
  wishesPerPhone: 3,
  /**
   * Each of the room's first `wishRushWishes` wishes orders this many more of the same toy in its
   * region: a craze the elves must build. 10 and 20 cost at most about 6 points of Readiness.
   */
  wishRushOrders: 10,
  wishRushWishes: 20,
  chaosCardsPerPhone: 1,
  chaosCardChoices: 3,
  /** A Head Elf plan has this many actions (only ones that raise the forecast), and is replaced by the playbook if it takes longer. */
  planMinActions: 1,
  planMaxActions: 5,
  planTimeoutSeconds: 8,
  /** Disaster strengths. */
  blizzardOfflineDays: 7,
  elfFluFraction: 0.5,
  toyCrazeWishes: 270,
  conveyorJamFactor: 0.65,
  /** Low enough that five cocoa breaks, the most a plan holds, win back what the oven cost. */
  ovenEnergyLoss: 0.12,
  /** Rudolph's flickering nose: the sleigh takes this share fewer wishes through the fog until it is cleared. */
  fogCapacityLoss: 0.2,
} satisfies Record<string, number>;
