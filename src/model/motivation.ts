// Pure functions behind the motivation layer: which money counts as wealth, where
// you stand on the milestone ladder, which goals were just reached, and roughly
// when the next ones will be. Like calculations.ts: no state, no side effects.

import type { Achievement, AchievementScope, AppData, Bucket, Milestone, Movement } from './types';
import { roundMoney } from './calculations';

// --- Wealth ----------------------------------------------------------------

function wealthBucketIds(data: AppData): Set<string> {
  return new Set(data.buckets.filter((b) => !b.archived && b.countsAsWealth).map((b) => b.id));
}

/** Current cash across active buckets that count as wealth. */
export function qualifyingWealth(data: AppData): number {
  const ids = wealthBucketIds(data);
  let sum = 0;
  for (const m of data.movements) if (ids.has(m.bucketId)) sum += m.amount;
  return roundMoney(sum);
}

export interface Point {
  date: string; // YYYY-MM-DD
  value: number; // running total at the end of that day
}

function running(movements: Movement[]): Point[] {
  const byDate = new Map<string, number>();
  for (const m of movements) byDate.set(m.date, (byDate.get(m.date) ?? 0) + m.amount);
  let total = 0;
  return [...byDate.keys()].sort().map((date) => {
    total += byDate.get(date) ?? 0;
    return { date, value: roundMoney(total) };
  });
}

/** Running total of qualifying wealth, one point per day with activity. */
export function wealthHistory(data: AppData): Point[] {
  const ids = wealthBucketIds(data);
  return running(data.movements.filter((m) => ids.has(m.bucketId)));
}

/**
 * Running "covered" amount for one bucket, matching fundedOf: for a 'target'
 * bucket, money spent on its purpose still counts, so those movements are skipped.
 */
export function bucketFundedHistory(bucket: Bucket, movements: Movement[]): Point[] {
  return running(
    movements.filter(
      (m) => m.bucketId === bucket.id && !(bucket.goalType === 'target' && m.kind === 'spend'),
    ),
  );
}

/** First day a running total reached `target`, or null if it never has. */
export function firstReached(history: Point[], target: number): Point | null {
  return history.find((p) => p.value >= target) ?? null;
}

// --- Milestones ------------------------------------------------------------

export type MilestoneState = 'achieved' | 'pending' | 'active' | 'upcoming';

export interface MilestoneView {
  milestone: Milestone;
  state: MilestoneState;
  achievement: Achievement | null;
  /** For achieved ones: is today's wealth still at or above it? */
  maintained: boolean;
}

export function sortedMilestones(data: AppData): Milestone[] {
  const ceiling = data.motivation.northStar?.amount ?? Infinity;
  return data.motivation.milestones
    .filter((m) => m.amount < ceiling) // the North Star itself is its own rung
    .sort((a, b) => a.amount - b.amount);
}

function findAchievement(data: AppData, scope: AchievementScope, refId: string, target: number) {
  return (
    data.motivation.achievements.find(
      (a) => a.scope === scope && a.refId === refId && a.target === target,
    ) ?? null
  );
}

/**
 * Where each milestone stands. 'pending' means wealth has reached it at some point
 * but the user hasn't seen the celebration yet; until they do, nothing above it
 * becomes active — finishing one goal should be felt before the next one appears.
 */
export function milestoneStates(data: AppData): MilestoneView[] {
  const wealth = qualifyingWealth(data);
  const history = wealthHistory(data);
  let activeAssigned = false;
  let blocked = false;

  return sortedMilestones(data).map((milestone) => {
    const achievement = findAchievement(data, 'wealth', milestone.id, milestone.amount);
    let state: MilestoneState;
    if (achievement) state = 'achieved';
    else if (firstReached(history, milestone.amount)) {
      state = 'pending';
      blocked = true;
    } else if (!activeAssigned && !blocked) {
      state = 'active';
      activeAssigned = true;
    } else state = 'upcoming';
    return { milestone, state, achievement, maintained: wealth >= milestone.amount };
  });
}

/** The one milestone to show as the current target, if any. */
export function activeMilestone(data: AppData): Milestone | null {
  return milestoneStates(data).find((v) => v.state === 'active')?.milestone ?? null;
}

// --- Bucket goals ----------------------------------------------------------

export type BucketGoalState =
  | { kind: 'none' } // no goal, or not reached yet
  | { kind: 'maintained'; achievement: Achievement }
  | { kind: 'below'; achievement: Achievement; missing: number };

/**
 * Has this bucket's goal been reached before, and is it still there? Only an
 * achievement for the bucket's *current* goal counts, so raising the goal starts
 * a fresh one while the old achievement stays in the history.
 */
export function bucketGoalState(data: AppData, bucket: Bucket, funded: number): BucketGoalState {
  if (bucket.goalAmount <= 0) return { kind: 'none' };
  const achievement = findAchievement(data, 'bucket', bucket.id, bucket.goalAmount);
  if (!achievement) return { kind: 'none' };
  if (funded >= bucket.goalAmount) return { kind: 'maintained', achievement };
  return { kind: 'below', achievement, missing: roundMoney(bucket.goalAmount - funded) };
}

// --- Pending achievements --------------------------------------------------

/** A goal that has been reached but not yet saved as an achievement. */
export type PendingAchievement = Omit<Achievement, 'id' | 'acknowledgedAt' | 'note'>;

/** Everything reached and not yet acknowledged, oldest first. */
export function pendingAchievements(data: AppData): PendingAchievement[] {
  const out: PendingAchievement[] = [];
  const history = wealthHistory(data);

  for (const view of milestoneStates(data)) {
    if (view.state !== 'pending') continue;
    const reached = firstReached(history, view.milestone.amount);
    if (!reached) continue;
    out.push({
      scope: 'wealth',
      refId: view.milestone.id,
      name: '', // the UI names it with the formatted amount, which needs the currency
      target: view.milestone.amount,
      achievedOn: reached.date,
      amountAtCompletion: reached.value,
      celebration: view.milestone.celebration,
    });
  }

  const star = data.motivation.northStar;
  if (star && !findAchievement(data, 'northStar', star.id, star.amount)) {
    const reached = firstReached(history, star.amount);
    if (reached) {
      out.push({
        scope: 'northStar',
        refId: star.id,
        name: star.name,
        target: star.amount,
        achievedOn: reached.date,
        amountAtCompletion: reached.value,
        celebration: star.celebration,
      });
    }
  }

  for (const bucket of data.buckets) {
    if (bucket.archived || bucket.goalAmount <= 0) continue;
    if (findAchievement(data, 'bucket', bucket.id, bucket.goalAmount)) continue;
    const reached = firstReached(bucketFundedHistory(bucket, data.movements), bucket.goalAmount);
    if (!reached) continue;
    out.push({
      scope: 'bucket',
      refId: bucket.id,
      name: bucket.name,
      target: bucket.goalAmount,
      achievedOn: reached.date,
      amountAtCompletion: reached.value,
      celebration: '',
    });
  }

  return out.sort((a, b) => a.achievedOn.localeCompare(b.achievedOn) || a.target - b.target);
}

// --- Estimates -------------------------------------------------------------

const DAYS_PER_MONTH = 30.4375;

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

function toISO(date: Date): string {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const d = parseISO(iso);
  d.setDate(d.getDate() + Math.round(days));
  return toISO(d);
}

function daysBetween(fromISO: string, toISO_: string): number {
  return Math.round((parseISO(toISO_).getTime() - parseISO(fromISO).getTime()) / 86_400_000);
}

/**
 * How much wealth grew per month, on average, over the last `months` months (or
 * since the first wealth movement, if that's more recent). Seeded "initial"
 * balances are left out — they're a starting point, not progress. Market moves
 * are included, since the app doesn't tell them apart from deposits.
 * Returns null with less than two months of history: too little to call a pace.
 */
export function observedMonthlyPace(data: AppData, today: string, months = 6): number | null {
  const ids = wealthBucketIds(data);
  const wealthMoves = data.movements.filter((m) => ids.has(m.bucketId));
  if (wealthMoves.length === 0) return null;
  const first = wealthMoves.reduce((min, m) => (m.date < min ? m.date : min), today);

  const windowStart = addDays(today, -months * DAYS_PER_MONTH);
  const start = first > windowStart ? first : windowStart;
  const spanMonths = daysBetween(start, today) / DAYS_PER_MONTH;
  if (spanMonths < 2) return null;

  let sum = 0;
  for (const m of wealthMoves) {
    if (m.kind === 'initial') continue;
    if (m.date > start && m.date <= today) sum += m.amount;
  }
  return roundMoney(sum / spanMonths);
}

/** The day `remaining` is covered at `monthlyRate`, or null if that never happens. */
export function estimateDate(remaining: number, monthlyRate: number | null, today: string): string | null {
  if (remaining <= 0) return today;
  if (monthlyRate === null || monthlyRate <= 0) return null;
  return addDays(today, (remaining / monthlyRate) * DAYS_PER_MONTH);
}

export interface Estimate {
  remaining: number;
  /** Using the monthly amount the user plans to save. */
  plan: { rate: number; date: string | null } | null;
  /** Using how fast wealth actually grew lately. */
  pace: { rate: number; date: string | null } | null;
  /** Earliest and latest of the dates above, when there's at least one. */
  range: { from: string; to: string } | null;
}

export function estimate(data: AppData, target: number, today: string): Estimate {
  const remaining = roundMoney(Math.max(0, target - qualifyingWealth(data)));
  const planRate = data.motivation.monthlyPlan;
  const paceRate = observedMonthlyPace(data, today);

  const plan = planRate > 0 ? { rate: planRate, date: estimateDate(remaining, planRate, today) } : null;
  const pace = paceRate !== null ? { rate: paceRate, date: estimateDate(remaining, paceRate, today) } : null;

  const dates = [plan?.date, pace?.date].filter((d): d is string => Boolean(d)).sort();
  const range = dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null;
  return { remaining, plan, pace, range };
}

// --- Ladder suggestion -----------------------------------------------------

const NICE_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5];

function niceNumbers(upTo: number): number[] {
  const out: number[] = [];
  for (let exp = 3; 10 ** exp <= upTo * 10; exp++) {
    for (const step of NICE_STEPS) {
      const value = step * 10 ** exp;
      if (value <= upTo) out.push(value);
    }
  }
  return out;
}

/**
 * A starting ladder for the user to edit: the round number just under current
 * wealth (so there's something to celebrate right away), then the next few round
 * numbers above it, stopping below the North Star. Currency-agnostic on purpose.
 */
export function suggestLadder(wealth: number, northStar: number | null, count = 5): number[] {
  const ceiling = northStar ?? Math.max(wealth, 1000) * 4;
  const candidates = niceNumbers(ceiling).filter((n) => n < ceiling);
  const below = candidates.filter((n) => n <= wealth);
  const above = candidates.filter((n) => n > wealth);

  // Keep the steps roughly 15%+ apart so each rung feels like a real step.
  const picked: number[] = [];
  let last = Math.max(wealth, 0);
  for (const n of above) {
    if (picked.length >= count) break;
    if (n >= last * 1.15) {
      picked.push(n);
      last = n;
    }
  }
  return below.length ? [below[below.length - 1], ...picked] : picked;
}
