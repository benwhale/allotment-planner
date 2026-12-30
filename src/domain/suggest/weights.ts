/**
 * How much each thing counts when the draft chooses a bed. These are our own judgements, to be tuned
 * by trying plots. What decides first is whether a crop finds a place at all, then what would harm
 * it, and then what does it good.
 */
export const WEIGHTS = {
  /** A crop that finds a place, and one that the owner called a must-have. */
  placed: 1000,
  mustHave: 3000,

  /**
   * After its own family, which is for a bed that had nothing else the year before. It is less by how
   * much of the bed that family had, and how long ago. The advice about a repeat is mild, but a plan
   * looks for another bed first.
   */
  repeat: 160,
  /** A disease in the soil. Only its owner puts a crop where it is to be avoided. */
  diseaseAvoid: 200,
  diseaseCaution: 60,
  /** A warning about the soil. */
  soilCaution: 70,
  /** Roots within a year of manure, which is more than they lose by a week or two of waiting. */
  manuredForRoots: 40,
  /** The bed has a record, and its family was not in it for long enough. */
  rotationClear: 12,
  /** Nobody knows what grew there: better than a warning, and worse than a clean record. */
  noHistory: 0,
  /** A family that needs no gap, but was there last year. Manure alone does not make up for it. */
  againNextYear: 45,

  /** A crop that wants manure in a bed that was fed, by how hungry it is, and in one that was not. */
  fed: { heavy: 30, moderate: 22, light: 15 },
  unfed: { heavy: 20, moderate: 12, light: 6 },
  /** Manure that a crop has no use for, and a hungry one would. */
  wasted: 16,

  /** For each tenth of the water that roots take, by what the crop needs. */
  thirst: { high: 12, medium: 6, low: 2 },
  /** From the bed that is nearest to a butt or a tap to the one that is furthest, for thirsty ones. */
  farFromWater: 6,

  /** Part shade for a crop that wants full sun, and shade by what the crop needs. */
  partShade: 35,
  shade: { full: 80, part: 35 },
  /** One that does not mind part shade leaves the sunny beds to the others. */
  likesShade: 8,

  /** A tall crop that keeps the sun off the beds behind it, or stands in the wind. */
  shadesOthers: 14,
  windy: 25,

  /**
   * At the end of the time for starting it. Halfway there, a quarter of this. It is more than what an
   * earlier crop does for it, so that nothing waits until summer for a bed when another is free.
   */
  late: 50,
  /** For each week that it is started after that. */
  overdueWeek: 5,
  /** For all of the harvest that starting later takes. A part of it counts for as much less. */
  lost: 60,
  /** For each week that young plants wait in their pots. */
  heldWeek: 2,
  /** For each week that one crop is lifted sooner than it had to be, to make way for the next. */
  hurriedWeek: 3,
  /** Two that are in the same place at the same time, because the owner has put them there. */
  crowded: 200,
  /** For each side of its part that is neither at the end of the bed nor beside another crop. */
  loose: 1.5,

  /** After a crop that does the ground good for it. One that needs little gains little. */
  goodAfter: { heavy: 10, moderate: 10, light: 4 },
  /** On ground that another crop has already, where the two are known to do well together. */
  among: 12,
  /**
   * The same for flowers that are there for that crop. By themselves they would do nothing for it, so
   * this is more than all that a better bed does for them.
   */
  helps: 150,
  /** Where that is only tradition. It is less than any warning takes off. */
  tradition: 40,
  /** Beside its own family, and beside another one that has a place in the rotation. */
  family: 10,
  mixed: 5,
  /** Beside one that does it good. It has to make up for two families in a bed, and little more. */
  neighbours: 10,
  neighbourTradition: 6,
  /** Beside one of its own family that a disease comes from. */
  spreads: 15,

  /** Another arrangement has other beds. */
  seenBefore: 15,
  /** A crop that gets more or less ground stays in its bed if it can. */
  stay: 40,
} as const;
