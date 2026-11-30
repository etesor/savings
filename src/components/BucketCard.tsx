import type { Bucket, Movement } from '../model/types';
import type { BucketGoalState } from '../model/motivation';
import {
  fundedOf,
  goalProgress,
  goalStatus,
  historySeries,
  remainingToGoal,
} from '../model/calculations';
import { accountLabel, formatCurrency, formatDate, formatPercent, formatSignedCurrency } from '../model/format';
import { ProgressBar } from './ProgressBar';
import { HistoryChart } from './HistoryChart';

const STATUS_LABEL: Record<string, string> = {
  reached: '¡Meta cumplida! 🎉',
  close: 'Casi lo logras',
  mid: 'Vas a la mitad',
  far: 'Apenas empezando',
  empty: 'Sin ahorro aún',
};

interface BucketCardProps {
  bucket: Bucket;
  balance: number;
  spent: number; // already spent on this bucket's purpose (positive)
  movements: Movement[]; // all movements (filtered inside for this bucket)
  /** Whether this goal was reached before, and whether it's still there. */
  goalState: BucketGoalState;
  currency: string;
  locale: string;
  expanded: boolean;
  onToggleExpand: () => void;
  onSetBalance: () => void;
  onMovement: () => void;
  onEdit: () => void;
  onEditMovement: (movement: Movement) => void;
  onDeleteMovement: (id: string) => void;
}

export function BucketCard({
  bucket,
  balance,
  spent,
  movements,
  goalState,
  currency,
  locale,
  expanded,
  onToggleExpand,
  onSetBalance,
  onMovement,
  onEdit,
  onEditMovement,
  onDeleteMovement,
}: BucketCardProps) {
  // The big number is cash on hand; the goal line and the bar measure what's
  // covered, which for a 'target' bucket includes what already went to its purpose.
  const covered = fundedOf(bucket, balance, spent);
  const countedSpent = covered - balance; // 0 for ongoing funds, where spends don't count
  const progress = goalProgress(bucket.goalAmount, covered);
  // Once a goal has been reached, dropping below it is a refill to do, not a
  // failure — so the card turns amber instead of red, and says so.
  const rawStatus = goalStatus(progress);
  const status = goalState.kind === 'below' && rawStatus !== 'reached' ? 'mid' : rawStatus;
  const remaining = remainingToGoal(bucket.goalAmount, covered);
  const excess = covered - bucket.goalAmount;
  const points = historySeries(bucket.id, movements);
  const recent = movements
    .filter((m) => m.bucketId === bucket.id)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, 8);

  return (
    <article className="card" style={{ ['--accent' as string]: bucket.color }} data-status={status}>
      <div className="card-accent" />
      <header className="card-head">
        <span className="drag-grip" title="Arrastra para reordenar" aria-hidden>
          ⠿
        </span>
        <div className="card-title">
          <h3>{bucket.name}</h3>
          <span className="tag">{accountLabel(bucket.account)}</span>
          {!bucket.countsAsWealth && (
            <span className="tag" title="No cuenta para tus hitos de patrimonio">
              Reserva
            </span>
          )}
        </div>
        <button type="button" className="icon-btn" onClick={onEdit} aria-label="Editar bucket">
          ✎
        </button>
      </header>

      <div className="balance">{formatCurrency(balance, currency, locale)}</div>
      <div className="goal-line muted">
        {bucket.goalAmount > 0 ? (
          <>
            {remaining > 0 ? (
              <span>
                Faltan <strong className="remaining">{formatCurrency(remaining, currency, locale)}</strong>{' '}
                de {formatCurrency(bucket.goalAmount, currency, locale)}
              </span>
            ) : (
              <span>
                Meta cumplida{excess > 0 ? ` · +${formatCurrency(excess, currency, locale)} extra` : ''}
              </span>
            )}
            <span className="pct" data-status={status}>
              {formatPercent(progress, locale)}
            </span>
          </>
        ) : (
          <span>Sin meta definida</span>
        )}
      </div>

      {bucket.goalAmount > 0 && (
        <ProgressBar
          progress={progress}
          status={status}
          spentProgress={goalProgress(bucket.goalAmount, countedSpent)}
        />
      )}
      {countedSpent > 0 && (
        <div className="spent-line muted">
          {formatCurrency(balance, currency, locale)} disponibles ·{' '}
          <strong>{formatCurrency(countedSpent, currency, locale)}</strong> ya gastados
        </div>
      )}
      <div className="status-label" data-status={status}>
        {goalState.kind === 'below'
          ? bucket.goalType === 'ongoing'
            ? `Por rellenar: faltan ${formatCurrency(goalState.missing, currency, locale)} · lograda el ${formatDate(goalState.achievement.achievedOn, locale)}`
            : `Meta lograda el ${formatDate(goalState.achievement.achievedOn, locale)} · hoy debajo`
          : goalState.kind === 'maintained'
            ? `Meta cumplida el ${formatDate(goalState.achievement.achievedOn, locale)} 🎉`
            : STATUS_LABEL[status]}
      </div>

      <div className="card-actions">
        <button type="button" className="btn small primary" onClick={onSetBalance}>
          Actualizar saldo
        </button>
        <button type="button" className="btn small" onClick={onMovement}>
          Movimiento
        </button>
        <button type="button" className="btn small ghost" onClick={onToggleExpand}>
          {expanded ? 'Ocultar' : 'Historial'}
        </button>
      </div>

      {expanded && (
        <div className="card-history">
          <HistoryChart points={points} color={bucket.color} currency={currency} locale={locale} />
          {recent.length > 0 && (
            <ul className="movements">
              {recent.map((m) => (
                <li key={m.id}>
                  <span className="mv-date muted">{formatDate(m.date, locale)}</span>
                  <button
                    type="button"
                    className="mv-note"
                    onClick={() => onEditMovement(m)}
                    title="Editar movimiento"
                  >
                    {m.note || movementKindLabel(m.kind)}
                  </button>
                  <span className={m.amount < 0 ? 'mv-amount neg' : 'mv-amount pos'}>
                    {formatSignedCurrency(m.amount, currency, locale)}
                  </span>
                  <button
                    type="button"
                    className="icon-btn tiny"
                    aria-label="Editar movimiento"
                    onClick={() => onEditMovement(m)}
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    className="icon-btn tiny"
                    aria-label="Eliminar movimiento"
                    onClick={() => onDeleteMovement(m.id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}

function movementKindLabel(kind: Movement['kind']): string {
  switch (kind) {
    case 'initial':
      return 'Saldo inicial';
    case 'deposit':
      return 'Depósito';
    case 'withdrawal':
      return 'Retiro';
    case 'spend':
      return 'Gastado en la meta';
    case 'transfer':
      return 'Transferencia';
    default:
      return 'Ajuste';
  }
}
