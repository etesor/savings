import { DEFAULT_CURRENCY, DEFAULT_LOCALE, SCHEMA_VERSION } from '../config';

/** Where the money physically lives. */
export type Account = 'bank' | 'broker';

/**
 * What a bucket's goal means, which decides how money leaving it is read:
 *  - 'target'  -> you're saving up for one thing (a trip, a laptop, a down payment).
 *                 Money spent *on that thing* still counts as covered — booking the
 *                 flight is the goal working, not the goal slipping.
 *  - 'ongoing' -> a balance you keep topped up (emergency fund, car maintenance).
 *                 Spending it is a setback you have to make back up.
 */
export type GoalType = 'target' | 'ongoing';

/**
 * The nature of a money movement. Everything is an event in an append-only log;
 * a bucket's balance is always derived by summing its movements — never stored.
 */
export type MovementKind =
  | 'initial' // seeding the starting balance you already had
  | 'deposit' // adding money
  | 'withdrawal' // taking money out for something other than what you saved it for
  | 'spend' // taking money out *for* what you saved it for (the goal stays covered)
  | 'adjustment' // correcting a mistake / reconciling
  | 'transfer'; // one leg of a bucket-to-bucket move (Phase 2)

export interface Bucket {
  id: string;
  name: string;
  /** Target amount in the account's base currency. 0 means "no goal set". */
  goalAmount: number;
  /** How spending against that goal is read. See GoalType. */
  goalType: GoalType;
  account: Account;
  /** Hex color used as the card accent. */
  color: string;
  /** Manual ordering on the dashboard. */
  sortOrder: number;
  archived: boolean;
  /**
   * Whether this money counts as wealth you're building (savings, investments,
   * retirement) rather than money already committed to spending (a card payment,
   * a holiday fund). Only wealth buckets move the milestones and the North Star.
   */
  countsAsWealth: boolean;
  createdAt: string; // ISO timestamp
}

export interface Movement {
  id: string;
  bucketId: string;
  date: string; // YYYY-MM-DD (the day the money moved)
  /** Signed: positive adds to the bucket, negative removes from it. */
  amount: number;
  kind: MovementKind;
  note: string;
  /** Links the two legs of a transfer together (Phase 2). */
  transferId?: string;
  createdAt: string; // ISO timestamp (when the record was entered)
}

/** One rung of the wealth ladder: a total to reach across all wealth buckets. */
export interface Milestone {
  id: string;
  amount: number;
  /** What the user promised themselves for reaching it. Free text, optional. */
  celebration: string;
}

/** The big, long-term destination. Never moves on its own once reached. */
export interface NorthStar {
  id: string;
  name: string;
  amount: number;
  celebration: string;
  activatedAt: string; // ISO timestamp
}

export type AchievementScope = 'wealth' | 'northStar' | 'bucket';

/**
 * A goal the user reached, recorded once and kept forever. Stored rather than
 * derived on purpose: later market drops, withdrawals or edits to old movements
 * must not erase it.
 */
export interface Achievement {
  id: string;
  scope: AchievementScope;
  /** Milestone id, NorthStar id, or bucket id — depending on scope. */
  refId: string;
  name: string;
  target: number;
  /** YYYY-MM-DD: the first day the target was reached. */
  achievedOn: string;
  /** ISO timestamp of when the user saw and saved it. */
  acknowledgedAt: string;
  /** How much there was on `achievedOn`. */
  amountAtCompletion: number;
  note: string;
  celebration: string;
}

export interface Motivation {
  northStar: NorthStar | null;
  /** The ladder of wealth milestones, any order (sorted when read). */
  milestones: Milestone[];
  achievements: Achievement[];
  /** How much the user intends to save per month. 0 = not set. */
  monthlyPlan: number;
}

export function createEmptyMotivation(): Motivation {
  return { northStar: null, milestones: [], achievements: [], monthlyPlan: 0 };
}

export interface AppData {
  schemaVersion: number;
  /** ISO 4217 code, e.g. "MXN". */
  currency: string;
  /** BCP 47 locale used for formatting, e.g. "es-MX". */
  locale: string;
  buckets: Bucket[];
  movements: Movement[];
  motivation: Motivation;
}

export function createEmptyData(): AppData {
  return {
    schemaVersion: SCHEMA_VERSION,
    currency: DEFAULT_CURRENCY,
    locale: DEFAULT_LOCALE,
    buckets: [],
    movements: [],
    motivation: createEmptyMotivation(),
  };
}
