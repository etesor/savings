import type { AppData } from '../model/types';
import { milestoneStates, qualifyingWealth, type MilestoneState } from '../model/motivation';
import { formatAmount, formatDate } from '../model/format';
import { achievementTitle } from './achievementTitle';

interface AchievementsViewProps {
  data: AppData;
  onRemove: (id: string) => void;
}

const STATE_LABEL: Record<MilestoneState, string> = {
  achieved: 'Logrado',
  pending: 'Por celebrar',
  active: 'Activo',
  upcoming: 'Siguiente',
};

/** The ladder (where you are) and the permanent history (what you've done). */
export function AchievementsView({ data, onRemove }: AchievementsViewProps) {
  const { currency, locale, motivation } = data;
  const money = (n: number) => formatAmount(n, currency, locale);
  const wealth = qualifyingWealth(data);
  const views = milestoneStates(data).reverse(); // highest first, like a ladder
  const star = motivation.northStar;
  const history = [...motivation.achievements].sort(
    (a, b) => b.achievedOn.localeCompare(a.achievedOn) || b.target - a.target,
  );

  return (
    <div className="form">
      {(star || views.length > 0) && (
        <section>
          <h3 className="section-title">Escalera</h3>
          <ol className="ladder">
            {star && (
              <li className="ladder-item ladder-star">
                <span>★ {star.name}</span>
                <span>{money(star.amount)}</span>
              </li>
            )}
            {views.map((v) => (
              <li key={v.milestone.id} className={`ladder-item ladder-${v.state}`}>
                <span>
                  {money(v.milestone.amount)}
                  {v.milestone.celebration && (
                    <span className="muted small"> · {v.milestone.celebration}</span>
                  )}
                </span>
                <span className="small ladder-state">
                  {v.state === 'achieved' && v.achievement
                    ? `✓ ${formatDate(v.achievement.achievedOn, locale)}${v.maintained ? '' : ' · hoy debajo'}`
                    : STATE_LABEL[v.state]}
                </span>
              </li>
            ))}
          </ol>
          <p className="muted small">Patrimonio que cuenta hoy: {money(wealth)}</p>
        </section>
      )}

      <section>
        <h3 className="section-title">Historial de logros</h3>
        {history.length === 0 ? (
          <p className="muted small">
            Aquí quedarán tus metas cumplidas, con su fecha, aunque el saldo cambie después.
          </p>
        ) : (
          <ul className="achievement-history">
            {history.map((a) => (
              <li key={a.id}>
                <div className="achievement-row">
                  <strong>🏅 {achievementTitle(a, currency, locale)}</strong>
                  <button
                    type="button"
                    className="icon-btn tiny"
                    aria-label={`Eliminar logro ${achievementTitle(a, currency, locale)}`}
                    title="Eliminar (por si se registró por error)"
                    onClick={() => onRemove(a.id)}
                  >
                    ×
                  </button>
                </div>
                <span className="muted small">
                  {formatDate(a.achievedOn, locale)} · con {money(a.amountAtCompletion)}
                  {a.celebration && ` · ${a.celebration}`}
                </span>
                {a.note && <p className="achievement-note small">“{a.note}”</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
