import { useState } from 'react';
import type { AppData } from '../model/types';
import { goalProgress, goalStatus } from '../model/calculations';
import {
  activeMilestone,
  estimate,
  milestoneStates,
  qualifyingWealth,
  type Estimate,
} from '../model/motivation';
import { formatAmount, formatDate, formatMonth, formatMonthRange, formatPercent, todayISO } from '../model/format';
import { ProgressBar } from './ProgressBar';
import { achievementTitle } from './achievementTitle';

interface MotivationPanelProps {
  data: AppData;
  onSetup: () => void;
  onShowAchievements: () => void;
}

/**
 * The first thing on the dashboard, in order of what matters day to day:
 * the next milestone (big), the long-term North Star (small), the latest win.
 */
export function MotivationPanel({ data, onSetup, onShowAchievements }: MotivationPanelProps) {
  const [showDetail, setShowDetail] = useState(false);
  const { currency, locale, motivation } = data;
  const money = (n: number) => formatAmount(n, currency, locale);
  const today = todayISO();

  const wealth = qualifyingWealth(data);
  const star = motivation.northStar;
  const starDone =
    star !== null &&
    motivation.achievements.some(
      (a) => a.scope === 'northStar' && a.refId === star.id && a.target === star.amount,
    );
  const milestone = activeMilestone(data);
  // A rung that was just reached keeps the spotlight until it's celebrated.
  const justReached = milestoneStates(data).find((v) => v.state === 'pending')?.milestone ?? null;
  // Most recently saved; among ones saved together, the most recently reached.
  const latest = [...motivation.achievements].sort(
    (a, b) =>
      b.acknowledgedAt.localeCompare(a.acknowledgedAt) || b.achievedOn.localeCompare(a.achievedOn),
  )[0];

  if (!star && motivation.milestones.length === 0) {
    return (
      <section className="motivation motivation-empty">
        <div>
          <h2>Ponle destino a tu ahorro</h2>
          <p className="muted small">
            Elige una meta grande de patrimonio y hitos intermedios para ir celebrando en el
            camino. Hoy cuentas con <strong>{money(wealth)}</strong> en patrimonio.
          </p>
        </div>
        <div className="motivation-links">
          <button type="button" className="btn primary" onClick={onSetup}>
            Configurar metas
          </button>
          {latest && (
            <button type="button" className="btn ghost" onClick={onShowAchievements}>
              Ver logros ({motivation.achievements.length})
            </button>
          )}
        </div>
      </section>
    );
  }

  // The main target: the next rung, or the North Star once the ladder is climbed.
  const target = justReached
    ? { label: '¡Hito alcanzado!', amount: justReached.amount }
    : milestone
    ? { label: 'Próximo hito', amount: milestone.amount }
    : star && !starDone
      ? { label: star.name, amount: star.amount }
      : null;

  return (
    <section className="motivation">
      {target ? (
        <div className="mo-target">
          <span className="muted small">{target.label}</span>
          <div className="mo-target-amount">{money(target.amount)}</div>
          <TargetProgress
            wealth={wealth}
            amount={target.amount}
            locale={locale}
            label={`Avance hacia ${money(target.amount)}`}
          />
          {justReached ? (
            <span className="small">Guarda tu logro para activar el siguiente hito.</span>
          ) : (
            <EstimateLine
              est={estimate(data, target.amount, today)}
              money={money}
              locale={locale}
              open={showDetail}
              onToggle={() => setShowDetail((v) => !v)}
            />
          )}
        </div>
      ) : (
        <div className="mo-target">
          <span className="muted small">¡Llegaste a tu destino!</span>
          <div className="mo-target-amount">{star ? star.name : 'Todos tus hitos'}</div>
          <p className="muted small">
            Tu logro queda guardado para siempre. Cuando quieras, define el siguiente destino.
          </p>
          <div>
            <button type="button" className="btn primary small" onClick={onSetup}>
              Definir siguiente meta
            </button>
          </div>
        </div>
      )}

      {star && (milestone || justReached) && (
        <div className="mo-star">
          <span aria-hidden>★</span>
          <span>
            <strong>{star.name}</strong> · {formatPercent(goalProgress(star.amount, wealth), locale)}{' '}
            de {money(star.amount)}
            <StarEstimate est={estimate(data, star.amount, today)} locale={locale} />
          </span>
        </div>
      )}

      <div className="mo-footer">
        <span className="muted small">
          Patrimonio que cuenta: <strong className="remaining">{money(wealth)}</strong>
        </span>
        {latest && (
          <span className="mo-latest small">
            🏅 {achievementTitle(latest, currency, locale)} · {formatDate(latest.achievedOn, locale)}
            {latest.note && <span className="muted"> · “{latest.note}”</span>}
          </span>
        )}
        <span className="motivation-links">
          <button type="button" className="link-btn small" onClick={onShowAchievements}>
            Logros y escalera
          </button>
          <button type="button" className="link-btn small" onClick={onSetup}>
            Editar metas
          </button>
        </span>
      </div>
    </section>
  );
}

function TargetProgress({
  wealth,
  amount,
  locale,
  label,
}: {
  wealth: number;
  amount: number;
  locale: string;
  label: string;
}) {
  const progress = goalProgress(amount, wealth);
  return (
    <>
      <ProgressBar progress={progress} status={goalStatus(progress)} label={label} />
      <span className="small">
        <strong>{formatPercent(progress, locale)}</strong>
      </span>
    </>
  );
}

function EstimateLine({
  est,
  money,
  locale,
  open,
  onToggle,
}: {
  est: Estimate;
  money: (n: number) => string;
  locale: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="mo-estimate">
      <span className="small">
        Faltan <strong className="remaining">{money(est.remaining)}</strong>
        {est.range ? (
          <>
            {' '}
            · ≈ <strong>{formatMonthRange(est.range.from, est.range.to, locale)}</strong>
          </>
        ) : null}
      </span>
      <button type="button" className="link-btn small" onClick={onToggle} aria-expanded={open}>
        {open ? 'Ocultar estimado' : '¿Cómo se calcula?'}
      </button>
      {open && (
        <ul className="mo-estimate-detail small">
          {est.plan ? (
            <li>
              Con tu plan ({money(est.plan.rate)}/mes):{' '}
              <strong>{est.plan.date ? formatMonth(est.plan.date, locale) : '—'}</strong>
            </li>
          ) : (
            <li className="muted">Sin plan mensual definido. Agrégalo en “Editar metas”.</li>
          )}
          {est.pace ? (
            <li>
              A tu ritmo de los últimos meses ({money(est.pace.rate)}/mes):{' '}
              <strong>
                {est.pace.date ? formatMonth(est.pace.date, locale) : 'sin estimado a este ritmo'}
              </strong>
            </li>
          ) : (
            <li className="muted">Aún no hay suficiente historial (2 meses) para medir tu ritmo.</li>
          )}
          <li className="muted">
            Tu ritmo real incluye lo que hizo el mercado. Es una estimación, no una garantía.
          </li>
        </ul>
      )}
    </div>
  );
}

function StarEstimate({ est, locale }: { est: Estimate; locale: string }) {
  if (!est.range) return null;
  return <span className="muted"> · ≈ {formatMonthRange(est.range.from, est.range.to, locale)}</span>;
}
