import { useState } from 'react';
import './App.css';
import { APP_COMMIT, APP_NAME, APP_VERSION, BUILD_DATE, SCHEMA_VERSION } from './config';
import { StoreProvider, useStore } from './state/store';
import type { Bucket } from './model/types';
import { bucketBalances, bucketSpent, fundedOf } from './model/calculations';
import { bucketGoalState, pendingAchievements } from './model/motivation';
import { Header } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { BucketCard } from './components/BucketCard';
import { BucketForm } from './components/BucketForm';
import { MovementForm, type EntryMode } from './components/MovementForm';
import { FileGate } from './components/FileGate';
import { Modal } from './components/Modal';
import { UndoToast } from './components/UndoToast';
import { MotivationPanel } from './components/MotivationPanel';
import { MotivationSetup } from './components/MotivationSetup';
import { AchievementModal } from './components/AchievementModal';
import { AchievementsView } from './components/AchievementsView';
import type { Movement } from './model/types';

type ModalState =
  | { kind: 'none' }
  | { kind: 'bucket-create' }
  | { kind: 'bucket-edit'; bucket: Bucket }
  | { kind: 'movement'; bucket: Bucket; mode: EntryMode }
  | { kind: 'movement-edit'; bucket: Bucket; movement: Movement }
  | { kind: 'motivation-setup' }
  | { kind: 'achievements' };

function Shell() {
  const store = useStore();
  const {
    data,
    status,
    addBucket,
    updateBucket,
    removeBucket,
    setArchived,
    addMovement,
    updateMovement,
    removeMovement,
    reorderBuckets,
    updateMotivation,
    saveAchievements,
    removeAchievement,
    setWealthBuckets,
  } = store;

  const [modal, setModal] = useState<ModalState>({ kind: 'none' });
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  // Pending achievements the user put off with "Más tarde" during this session.
  const [laterKey, setLaterKey] = useState<string | null>(null);

  if (status === 'loading') {
    return <div className="center-screen muted">Cargando…</div>;
  }
  if (status === 'welcome' || status === 'needs-permission') {
    return <FileGate />;
  }

  const balances = bucketBalances(data);
  const spends = bucketSpent(data);
  const activeBuckets = data.buckets
    .filter((b) => !b.archived)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const pending = pendingAchievements(data);
  const pendingKey = pending.map((p) => `${p.scope}:${p.refId}:${p.target}`).join('|');
  // Celebrate only when nothing else is open, and come back if something new is reached.
  const showAchievement =
    pending.length > 0 && modal.kind === 'none' && !store.readOnly && laterKey !== pendingKey;

  function toggleExpand(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleDrop(targetId: string) {
    setOverId(null);
    const draggedId = dragId;
    setDragId(null);
    if (!draggedId || draggedId === targetId) return;
    const ids = activeBuckets.map((b) => b.id);
    const from = ids.indexOf(draggedId);
    const to = ids.indexOf(targetId);
    if (from === -1 || to === -1) return;
    ids.splice(from, 1);
    ids.splice(to, 0, draggedId);
    reorderBuckets(ids);
  }

  return (
    <div className="app">
      <Header onNewBucket={() => setModal({ kind: 'bucket-create' })} />

      {store.readOnly && (
        <div className="readonly-banner" role="alert">
          <strong>Actualiza la app.</strong> Estos datos se guardaron con una versión más
          nueva. Puedes verlos, pero los cambios no se guardarán hasta que recargues con la
          versión actual.
        </div>
      )}

      <main className="content">
        <MotivationPanel
          data={data}
          onSetup={() => setModal({ kind: 'motivation-setup' })}
          onShowAchievements={() => setModal({ kind: 'achievements' })}
        />
        <Dashboard data={data} />

        {activeBuckets.length === 0 ? (
          <div className="empty">
            <p>Aún no tienes buckets de ahorro.</p>
            <button
              type="button"
              className="btn primary"
              onClick={() => setModal({ kind: 'bucket-create' })}
            >
              Crear mi primer bucket
            </button>
          </div>
        ) : (
          <div className="bucket-grid">
            {activeBuckets.map((bucket) => (
              <div
                key={bucket.id}
                className={
                  'grid-item' +
                  (dragId === bucket.id ? ' dragging' : '') +
                  (overId === bucket.id && dragId && dragId !== bucket.id ? ' drag-over' : '')
                }
                draggable
                onDragStart={(e) => {
                  // Don't start a drag from an interactive control inside the card.
                  if ((e.target as HTMLElement).closest('button, input, a')) {
                    e.preventDefault();
                    return;
                  }
                  setDragId(bucket.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setOverId(null);
                }}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (overId !== bucket.id) setOverId(bucket.id);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(bucket.id);
                }}
              >
                <BucketCard
                  bucket={bucket}
                  balance={balances.get(bucket.id) ?? 0}
                  spent={spends.get(bucket.id) ?? 0}
                  movements={data.movements}
                  goalState={bucketGoalState(
                    data,
                    bucket,
                    fundedOf(bucket, balances.get(bucket.id) ?? 0, spends.get(bucket.id) ?? 0),
                  )}
                  currency={data.currency}
                  locale={data.locale}
                  expanded={expanded.has(bucket.id)}
                  onToggleExpand={() => toggleExpand(bucket.id)}
                  onSetBalance={() => setModal({ kind: 'movement', bucket, mode: 'balance' })}
                  onMovement={() => setModal({ kind: 'movement', bucket, mode: 'delta' })}
                  onEdit={() => setModal({ kind: 'bucket-edit', bucket })}
                  onEditMovement={(movement) => setModal({ kind: 'movement-edit', bucket, movement })}
                  onDeleteMovement={removeMovement}
                />
              </div>
            ))}
          </div>
        )}
      </main>

      {modal.kind === 'bucket-create' && (
        <Modal title="Nuevo bucket" onClose={() => setModal({ kind: 'none' })}>
          <BucketForm
            currency={data.currency}
            locale={data.locale}
            onCreate={addBucket}
            onUpdate={updateBucket}
            onClose={() => setModal({ kind: 'none' })}
          />
        </Modal>
      )}

      {modal.kind === 'bucket-edit' && (
        <Modal title="Editar bucket" onClose={() => setModal({ kind: 'none' })}>
          <BucketForm
            initial={modal.bucket}
            spent={spends.get(modal.bucket.id) ?? 0}
            currency={data.currency}
            locale={data.locale}
            onCreate={addBucket}
            onUpdate={updateBucket}
            onArchive={setArchived}
            onDelete={removeBucket}
            onClose={() => setModal({ kind: 'none' })}
          />
        </Modal>
      )}

      {modal.kind === 'movement' && (
        <Modal title={modal.bucket.name} onClose={() => setModal({ kind: 'none' })}>
          <MovementForm
            bucket={modal.bucket}
            currentBalance={balances.get(modal.bucket.id) ?? 0}
            movements={data.movements}
            currency={data.currency}
            locale={data.locale}
            defaultMode={modal.mode}
            onSubmit={addMovement}
            onClose={() => setModal({ kind: 'none' })}
          />
        </Modal>
      )}

      {modal.kind === 'movement-edit' && (
        <Modal title="Editar movimiento" onClose={() => setModal({ kind: 'none' })}>
          <MovementForm
            bucket={modal.bucket}
            currentBalance={balances.get(modal.bucket.id) ?? 0}
            movements={data.movements}
            currency={data.currency}
            locale={data.locale}
            movement={modal.movement}
            onSubmit={addMovement}
            onUpdate={updateMovement}
            onDelete={removeMovement}
            onClose={() => setModal({ kind: 'none' })}
          />
        </Modal>
      )}

      {modal.kind === 'motivation-setup' && (
        <Modal title="Tus metas" onClose={() => setModal({ kind: 'none' })}>
          <MotivationSetup
            data={data}
            onSave={(wealthIds, patch) => {
              setWealthBuckets(wealthIds);
              updateMotivation(patch);
            }}
            onClose={() => setModal({ kind: 'none' })}
          />
        </Modal>
      )}

      {modal.kind === 'achievements' && (
        <Modal title="Logros" onClose={() => setModal({ kind: 'none' })}>
          <AchievementsView data={data} onRemove={removeAchievement} />
        </Modal>
      )}

      {showAchievement && (
        <AchievementModal
          key={pendingKey}
          pending={pending}
          currency={data.currency}
          locale={data.locale}
          onSave={saveAchievements}
          onLater={() => setLaterKey(pendingKey)}
        />
      )}

      <VersionLabel />

      <UndoToast />
    </div>
  );
}

/** Which build this is — to tell versions apart after an update. */
function VersionLabel() {
  const built = new Date(BUILD_DATE).toLocaleString();
  return (
    <footer className="app-footer muted small">
      <span title={`Compilado el ${built}`}>
        {APP_NAME} v{APP_VERSION} · {APP_COMMIT} · datos v{SCHEMA_VERSION}
      </span>
    </footer>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
