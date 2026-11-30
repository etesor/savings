import { describe, expect, it } from 'vitest';
import type { AppData, Bucket, Movement } from './types';
import { createEmptyData } from './types';
import {
  activeMilestone,
  bucketGoalState,
  estimate,
  milestoneStates,
  observedMonthlyPace,
  pendingAchievements,
  qualifyingWealth,
  suggestLadder,
} from './motivation';

let n = 0;
function bucket(over: Partial<Bucket> = {}): Bucket {
  return {
    id: over.id ?? `b${n++}`,
    name: 'B',
    goalAmount: 0,
    goalType: 'ongoing',
    account: 'bank',
    color: '#000',
    sortOrder: 0,
    archived: false,
    countsAsWealth: true,
    createdAt: '2026-01-01T00:00:00Z',
    ...over,
  };
}
function mv(bucketId: string, date: string, amount: number, kind: Movement['kind'] = 'deposit'): Movement {
  return { id: `m${n++}`, bucketId, date, amount, kind, note: '', createdAt: date };
}
function data(buckets: Bucket[], movements: Movement[]): AppData {
  return { ...createEmptyData(), buckets, movements };
}

describe('qualifyingWealth', () => {
  it('counts only active wealth buckets', () => {
    const d = data(
      [bucket({ id: 'w' }), bucket({ id: 'r', countsAsWealth: false }), bucket({ id: 'a', archived: true })],
      [mv('w', '2026-01-01', 100), mv('r', '2026-01-01', 50), mv('a', '2026-01-01', 25)],
    );
    expect(qualifyingWealth(d)).toBe(100);
  });
});

describe('milestones', () => {
  const base = () => {
    const d = data([bucket({ id: 'w' })], [mv('w', '2026-01-10', 250, 'initial'), mv('w', '2026-03-05', 100)]);
    d.motivation.milestones = [
      { id: 'm400', amount: 400, celebration: '' },
      { id: 'm300', amount: 300, celebration: 'cena' },
      { id: 'm200', amount: 200, celebration: '' },
    ];
    return d;
  };

  it('marks reached-but-unsaved rungs pending and holds the next one back', () => {
    const states = milestoneStates(base()).map((v) => [v.milestone.amount, v.state]);
    expect(states).toEqual([
      [200, 'pending'],
      [300, 'pending'],
      [400, 'upcoming'],
    ]);
    expect(activeMilestone(base())).toBeNull();
  });

  it('backfills the first date each rung was crossed', () => {
    const pending = pendingAchievements(base()).filter((p) => p.scope === 'wealth');
    expect(pending.map((p) => [p.target, p.achievedOn, p.amountAtCompletion, p.celebration])).toEqual([
      [200, '2026-01-10', 250, ''],
      [300, '2026-03-05', 350, 'cena'],
    ]);
  });

  it('activates the next rung once earlier ones are saved, and keeps them after a drop', () => {
    const d = base();
    d.motivation.achievements = [200, 300].map((amount) => ({
      id: `a${amount}`,
      scope: 'wealth' as const,
      refId: `m${amount}`,
      name: '',
      target: amount,
      achievedOn: '2026-01-10',
      acknowledgedAt: '2026-03-06T00:00:00Z',
      amountAtCompletion: amount,
      note: '',
      celebration: '',
    }));
    expect(activeMilestone(d)?.amount).toBe(400);

    d.movements.push(mv('w', '2026-04-01', -80, 'withdrawal')); // now 270
    const views = milestoneStates(d);
    expect(views.find((v) => v.milestone.amount === 300)).toMatchObject({ state: 'achieved', maintained: false });
    expect(pendingAchievements(d)).toEqual([]);
  });

  it('treats the North Star as its own goal, not a ladder rung', () => {
    const d = base();
    d.motivation.northStar = { id: 'ns', name: 'Meta', amount: 300, celebration: '', activatedAt: '' };
    expect(milestoneStates(d).map((v) => v.milestone.amount)).toEqual([200]);
    expect(pendingAchievements(d).map((p) => p.scope)).toEqual(['wealth', 'northStar']);
  });
});

describe('bucket goals', () => {
  it('a target bucket keeps its goal after spending on it', () => {
    const b = bucket({ id: 't', goalType: 'target', goalAmount: 100 });
    const d = data([b], [mv('t', '2026-01-01', 100), mv('t', '2026-02-01', -60, 'spend')]);
    expect(pendingAchievements(d)).toMatchObject([{ scope: 'bucket', achievedOn: '2026-01-01' }]);
  });

  it('a maintained fund that drops needs a refill, and raising the goal starts over', () => {
    const b = bucket({ id: 'e', goalAmount: 100 });
    const d = data([b], [mv('e', '2026-01-01', 120), mv('e', '2026-02-01', -50, 'withdrawal')]);
    d.motivation.achievements = [
      {
        id: 'x', scope: 'bucket', refId: 'e', name: 'E', target: 100, achievedOn: '2026-01-01',
        acknowledgedAt: '', amountAtCompletion: 120, note: '', celebration: '',
      },
    ];
    expect(bucketGoalState(d, b, 70)).toEqual({ kind: 'below', achievement: d.motivation.achievements[0], missing: 30 });
    expect(bucketGoalState(d, { ...b, goalAmount: 200 }, 70)).toEqual({ kind: 'none' });
  });
});

describe('estimates', () => {
  const d = () => {
    const x = data(
      [bucket({ id: 'w' })],
      [
        mv('w', '2026-01-01', 10_000, 'initial'),
        mv('w', '2026-03-01', 1_000),
        mv('w', '2026-05-01', 1_000),
        mv('w', '2026-07-01', 1_000),
      ],
    );
    return x;
  };

  it('ignores seeded balances when measuring pace', () => {
    // 3,000 over ~6 months (window starts after the initial seed)
    const pace = observedMonthlyPace(d(), '2026-07-01') ?? 0;
    expect(pace).toBeGreaterThan(495);
    expect(pace).toBeLessThan(510);
  });

  it('needs two months of history before calling a pace', () => {
    expect(observedMonthlyPace(d(), '2026-02-15')).toBeNull();
  });

  it('gives a range from plan and pace, and nothing when neither can finish', () => {
    const x = d();
    x.motivation.monthlyPlan = 1_000;
    const e = estimate(x, 16_000, '2026-07-01'); // 3,000 to go
    expect(e.remaining).toBe(3_000);
    expect(e.plan?.date).toBe('2026-09-30');
    expect(e.range?.from).toBe(e.plan?.date);
    expect(e.range?.to).toBe(e.pace?.date);

    x.motivation.monthlyPlan = 0;
    x.movements.push(mv('w', '2026-07-01', -5_000, 'withdrawal'));
    expect(estimate(x, 16_000, '2026-07-01').range).toBeNull();
  });
});

describe('suggestLadder', () => {
  it('suggests round steps around current wealth, below the North Star', () => {
    expect(suggestLadder(334_474.87, 1_000_000)).toEqual([300_000, 400_000, 500_000, 600_000, 750_000]);
  });
  it('works from zero', () => {
    expect(suggestLadder(0, null)[0]).toBe(1_000);
  });
});
