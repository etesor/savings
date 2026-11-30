import { useState } from 'react';
import type { PendingAchievement } from '../model/motivation';
import type { NewAchievement } from '../state/store';
import { formatAmount, formatDate } from '../model/format';
import { achievementTitle } from './achievementTitle';
import { Modal } from './Modal';

interface AchievementModalProps {
  pending: PendingAchievement[];
  currency: string;
  locale: string;
  onSave: (items: NewAchievement[]) => void;
  /** Close without saving; it comes back next time the app opens. */
  onLater: () => void;
}

/**
 * The moment of completion. One goal gets the full screen — the stats, the
 * celebration planned for it, room for a short reflection. Several at once
 * (typically right after setup, for goals reached in the past) are listed
 * together so the user isn't clicking through a stack of popups.
 */
export function AchievementModal({ pending, currency, locale, onSave, onLater }: AchievementModalProps) {
  const [note, setNote] = useState('');
  const title = (p: PendingAchievement) => achievementTitle(p, currency, locale);
  const withNames = (items: PendingAchievement[], noteText: string): NewAchievement[] =>
    items.map((p) => ({ ...p, name: p.name || title(p), note: noteText.trim() }));

  if (pending.length === 1) {
    const p = pending[0];
    return (
      <Modal title="¡Lo lograste!" onClose={onLater}>
        <div className="form achievement">
          <div className="achievement-hero" aria-hidden>
            🎉
          </div>
          <h3 className="achievement-name">{title(p)}</h3>
          <dl className="achievement-stats">
            <div>
              <dt className="muted small">Alcanzado el</dt>
              <dd>{formatDate(p.achievedOn, locale)}</dd>
            </div>
            <div>
              <dt className="muted small">Con</dt>
              <dd>{formatAmount(p.amountAtCompletion, currency, locale)}</dd>
            </div>
          </dl>
          {p.celebration && (
            <p className="achievement-celebration">
              Tu celebración: <strong>{p.celebration}</strong>
            </p>
          )}
          <label className="field">
            <span>¿Qué quieres recordar de este momento? (opcional)</span>
            <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="form-actions">
            <span className="spacer" />
            <button type="button" className="btn ghost" onClick={onLater}>
              Más tarde
            </button>
            <button type="button" className="btn primary" onClick={() => onSave(withNames(pending, note))}>
              Guardar logro
            </button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={`Ya lograste ${pending.length} metas`} onClose={onLater}>
      <div className="form achievement">
        <p className="muted small">
          Estas metas ya se alcanzaron. Guárdalas para que queden en tu historial, aunque el saldo
          cambie después.
        </p>
        <ul className="achievement-list">
          {pending.map((p) => (
            <li key={`${p.scope}-${p.refId}-${p.target}`}>
              <span>🏅 {title(p)}</span>
              <span className="muted small">{formatDate(p.achievedOn, locale)}</span>
            </li>
          ))}
        </ul>
        <label className="field">
          <span>Una nota para todas (opcional)</span>
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="form-actions">
          <span className="spacer" />
          <button type="button" className="btn ghost" onClick={onLater}>
            Más tarde
          </button>
          <button type="button" className="btn primary" onClick={() => onSave(withNames(pending, note))}>
            Guardar logros
          </button>
        </div>
      </div>
    </Modal>
  );
}
