import { useMemo, useState } from 'react';
import type { AppData, Milestone, Motivation, NorthStar } from '../model/types';
import { bucketBalances, roundMoney } from '../model/calculations';
import { suggestLadder, wealthHistory } from '../model/motivation';
import { formatAmount } from '../model/format';
import { MoneyInput } from './MoneyInput';

interface MotivationSetupProps {
  data: AppData;
  onSave: (wealthIds: string[], patch: Partial<Motivation>) => void;
  onClose: () => void;
}

interface Row {
  id: string;
  amount: number | null;
  celebration: string;
}

/**
 * One form for everything the motivation layer needs. All of it is the user's
 * own — nothing here is prefilled except the round-number ladder suggestion.
 */
export function MotivationSetup({ data, onSave, onClose }: MotivationSetupProps) {
  const { currency, locale, motivation } = data;
  const money = (n: number) => formatAmount(n, currency, locale);
  const balances = bucketBalances(data);
  const active = data.buckets.filter((b) => !b.archived).sort((a, b) => a.sortOrder - b.sortOrder);

  const [wealthIds, setWealthIds] = useState<Set<string>>(
    new Set(active.filter((b) => b.countsAsWealth).map((b) => b.id)),
  );
  const star = motivation.northStar;
  const [starName, setStarName] = useState(star?.name ?? '');
  const [starAmount, setStarAmount] = useState<number | null>(star?.amount ?? null);
  const [starCelebration, setStarCelebration] = useState(star?.celebration ?? '');
  const [rows, setRows] = useState<Row[]>(
    [...motivation.milestones]
      .sort((a, b) => a.amount - b.amount)
      .map((m) => ({ id: m.id, amount: m.amount, celebration: m.celebration })),
  );
  const [monthlyPlan, setMonthlyPlan] = useState<number | null>(motivation.monthlyPlan || null);

  const wealth = roundMoney(
    active.filter((b) => wealthIds.has(b.id)).reduce((sum, b) => sum + (balances.get(b.id) ?? 0), 0),
  );
  // The highest the wealth total (with the buckets ticked above) has ever been —
  // rungs at or below it will be recorded as already reached, with their date.
  const peak = useMemo(() => {
    const draft = {
      ...data,
      buckets: data.buckets.map((b) => ({ ...b, countsAsWealth: wealthIds.has(b.id) })),
    };
    return wealthHistory(draft).reduce((max, p) => Math.max(max, p.value), 0);
  }, [data, wealthIds]);

  function toggleWealth(id: string) {
    setWealthIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function suggest() {
    const existing = new Map(rows.map((r) => [r.amount, r]));
    setRows(
      suggestLadder(wealth, starAmount).map(
        (amount) => existing.get(amount) ?? { id: uid(), amount, celebration: '' },
      ),
    );
  }

  const starValid = starName.trim() === '' ? starAmount === null : (starAmount ?? 0) > 0;
  const valid = starValid;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;

    let northStar: NorthStar | null = null;
    if (starName.trim() && starAmount) {
      // A reached North Star is never moved: changing it starts a new one, and the
      // old achievement stays in the history under its own id.
      const reached =
        star !== null &&
        motivation.achievements.some(
          (a) => a.scope === 'northStar' && a.refId === star.id && a.target === star.amount,
        );
      const changed = star !== null && (star.amount !== starAmount || star.name !== starName.trim());
      northStar =
        star && !(reached && changed)
          ? { ...star, name: starName.trim(), amount: starAmount, celebration: starCelebration.trim() }
          : {
              id: uid(),
              name: starName.trim(),
              amount: starAmount,
              celebration: starCelebration.trim(),
              activatedAt: new Date().toISOString(),
            };
    }

    const seen = new Set<number>();
    const milestones: Milestone[] = rows
      .filter((r) => (r.amount ?? 0) > 0)
      .filter((r) => (seen.has(r.amount!) ? false : (seen.add(r.amount!), true)))
      .map((r) => ({ id: r.id, amount: r.amount!, celebration: r.celebration.trim() }));

    onSave([...wealthIds], { northStar, milestones, monthlyPlan: monthlyPlan ?? 0 });
    onClose();
  }

  return (
    <form className="form" onSubmit={submit}>
      <fieldset className="field-group">
        <legend>¿Qué cuenta como patrimonio?</legend>
        <p className="muted small">
          Deja fuera el dinero que ya tiene destino (pago de tarjeta, vacaciones, regalos) para que
          tus hitos midan lo que de verdad estás construyendo.
        </p>
        {active.length === 0 && <p className="muted small">Aún no tienes buckets.</p>}
        {active.map((b) => (
          <label key={b.id} className="check-field">
            <input type="checkbox" checked={wealthIds.has(b.id)} onChange={() => toggleWealth(b.id)} />
            <span className="grow">{b.name}</span>
            <span className="muted small">{money(balances.get(b.id) ?? 0)}</span>
          </label>
        ))}
        <p className="small">
          Patrimonio que cuenta: <strong>{money(wealth)}</strong>
        </p>
      </fieldset>

      <fieldset className="field-group">
        <legend>Tu Estrella del Norte</legend>
        <p className="muted small">Una meta grande y lejana que le da sentido a todo lo demás.</p>
        <label className="field">
          <span>Nombre</span>
          <input
            type="text"
            value={starName}
            onChange={(e) => setStarName(e.target.value)}
            placeholder="ej. Mi primer gran meta"
          />
        </label>
        <label className="field">
          <span>Monto</span>
          <MoneyInput value={starAmount} onChange={setStarAmount} locale={locale} />
        </label>
        <label className="field">
          <span>Cómo lo vas a celebrar (opcional)</span>
          <input
            type="text"
            value={starCelebration}
            onChange={(e) => setStarCelebration(e.target.value)}
          />
        </label>
        {!starValid && <p className="small warn-text">Ponle nombre y monto, o deja ambos vacíos.</p>}
      </fieldset>

      <fieldset className="field-group">
        <legend>Hitos en el camino</legend>
        <p className="muted small">
          Metas intermedias, idealmente a unos meses de distancia cada una. Sólo una está activa a la
          vez.
        </p>
        {rows.map((row, i) => {
          const reached = (row.amount ?? 0) > 0 && (row.amount ?? 0) <= peak;
          return (
            <div key={row.id} className="ladder-row">
              <MoneyInput
                value={row.amount}
                onChange={(amount) =>
                  setRows((prev) => prev.map((r, j) => (j === i ? { ...r, amount } : r)))
                }
                locale={locale}
              />
              <input
                type="text"
                aria-label="Celebración"
                placeholder="Celebración (opcional)"
                value={row.celebration}
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((r, j) => (j === i ? { ...r, celebration: e.target.value } : r)),
                  )
                }
              />
              <button
                type="button"
                className="icon-btn"
                aria-label="Quitar hito"
                onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))}
              >
                ×
              </button>
              {reached && <span className="ladder-reached small">✓ ya alcanzado</span>}
            </div>
          );
        })}
        <div className="row">
          <button
            type="button"
            className="btn small"
            onClick={() => setRows((prev) => [...prev, { id: uid(), amount: null, celebration: '' }])}
          >
            + Agregar hito
          </button>
          <button type="button" className="btn small ghost" onClick={suggest}>
            Sugerir montos redondos
          </button>
        </div>
      </fieldset>

      <fieldset className="field-group">
        <legend>Plan mensual (opcional)</legend>
        <p className="muted small">
          Cuánto piensas ahorrar al mes. Se usa sólo para estimar fechas; tu ritmo real también se
          calcula de tu historial.
        </p>
        <MoneyInput value={monthlyPlan} onChange={setMonthlyPlan} locale={locale} />
      </fieldset>

      <div className="form-actions">
        <span className="spacer" />
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancelar
        </button>
        <button type="submit" className="btn primary" disabled={!valid}>
          Guardar
        </button>
      </div>
    </form>
  );
}

function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}
