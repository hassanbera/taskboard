import { useEffect, useState, type DragEvent, type FormEvent } from 'react';
import { Plus, Search, CalendarDays, ArrowUp, ArrowDown, Trash2 } from 'lucide-react';
import { api, message, date } from './lib/api';
import { Shell, Modal, Notice, BoardSkeleton, Empty } from './components/ui';
import { Button } from './components/ui/button';
import { Input } from './components/ui/input';
import { Textarea } from './components/ui/textarea';
import { NativeSelect } from './components/ui/native-select';
import type { Board, BoardSummary, Card } from './types';
type Priority = Card['priority'];
// The same label always gets the same tone.
const tone = (label: string) =>
  [...label].reduce((n, ch) => (n * 23 + ch.codePointAt(0)!) % 9973, 0) % 6;
export default function App() {
  const [boards, setBoards] = useState<BoardSummary[]>([]),
    [board, setBoard] = useState<Board | null>(null);
  const [selected, setSelected] = useState(''),
    [search, setSearch] = useState(''),
    [priority, setPriority] = useState<Priority | ''>(''),
    [error, setError] = useState('');
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<'board' | 'card' | null>(null),
    [editing, setEditing] = useState<Card | null>(null),
    [target, setTarget] = useState(''),
    [addingColumn, setAddingColumn] = useState(false);
  const [dragging, setDragging] = useState(''),
    [over, setOver] = useState<{ column: string; card: string } | null>(null);
  async function refresh(id = selected) {
    const list = await api<BoardSummary[]>('/boards');
    setBoards(list);
    const next = id || list[0]?.id || '';
    setSelected(next);
    setBoard(next ? await api<Board>('/boards/' + next) : null);
  }
  useEffect(() => {
    refresh()
      .catch((e) => setError(message(e)))
      .finally(() => setLoading(false));
  }, []);
  async function choose(id: string) {
    setLoading(true);
    try {
      await refresh(id);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }
  async function mutate(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
      await refresh();
      setModal(null);
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  // Without a position the card goes to the end of the column.
  async function move(cardId: string, columnId: string, position?: number) {
    await mutate(() =>
      api('/cards/' + cardId + '/move', {
        method: 'PATCH',
        body: JSON.stringify({ columnId, position }),
      }),
    );
  }
  async function addColumn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = new FormData(e.currentTarget).get('name');
    const added = await mutate(() =>
      api('/boards/' + selected + '/columns', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    );
    if (added) setAddingColumn(false);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (modal === 'board') {
      setBusy(true);
      try {
        const created = await api<Board>('/boards', {
          method: 'POST',
          body: JSON.stringify({ name: f.get('name'), description: f.get('description') }),
        });
        await refresh(created.id);
        setModal(null);
      } catch (e) {
        setError(message(e));
      } finally {
        setBusy(false);
      }
      return;
    }
    const body = {
      title: f.get('title'),
      description: f.get('description'),
      assignee: f.get('assignee'),
      label: f.get('label'),
      priority: f.get('priority'),
      dueDate: f.get('dueDate') || null,
      ...(!editing ? { columnId: target } : {}),
    };
    await mutate(() =>
      api(editing ? '/cards/' + editing.id : '/cards', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
      }),
    );
  }
  const columns = board?.columns ?? [],
    all = columns.flatMap((c) => c.cards),
    lastColumn = columns.at(-1)?.id,
    done = columns.at(-1)?.cards.length ?? 0;
  const progress = all.length ? Math.round((done / all.length) * 100) : 0;
  const filtered = search !== '' || priority !== '';
  const matches = (c: Card) =>
    (c.title + c.label + c.assignee)
      .toLocaleLowerCase('tr')
      .includes(search.toLocaleLowerCase('tr')) &&
    (!priority || c.priority === priority);
  const shown = all.filter(matches).length;
  const today = new Date().toISOString().slice(0, 10);
  function newCard(columnId: string) {
    setTarget(columnId);
    setEditing(null);
    setModal('card');
  }
  function dragOver(e: DragEvent<HTMLElement>, column: string) {
    e.preventDefault();
    if (!dragging) return;
    const card = (e.target as HTMLElement).closest<HTMLElement>('[data-card]')?.dataset.card ?? '';
    if (over?.column !== column || over.card !== card) setOver({ column, card });
  }
  function dragEnd() {
    setDragging('');
    setOver(null);
  }
  return (
    <Shell>
      <header className="board-bar">
        <h1 className="brand">TaskBoard</h1>
        <div className="bar-board">
          <NativeSelect
            className="max-w-64 bg-card font-medium"
            aria-label="Pano seç"
            title={board?.description || undefined}
            value={selected}
            disabled={!boards.length}
            onChange={(e) => choose(e.target.value)}
          >
            {boards.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        {board && (
          <div className="bar-meta">
            <span>{filtered ? shown + ' / ' + all.length : all.length} görev</span>
            <span
              className="progress"
              role="progressbar"
              aria-label="İlerleme"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              title="Son sütundaki görevlerin oranı"
            >
              İlerleme
              <span className="progress-track">
                <span style={{ width: progress + '%' }} />
              </span>
              %{progress}
            </span>
          </div>
        )}
        <div className="bar-filters">
          <label className="search">
            <Search className="search-icon" size={16} />
            <Input
              className="bg-card pl-8"
              type="search"
              placeholder="Görev, kişi veya etiket ara…"
              aria-label="Görevlerde ara"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <NativeSelect
            className="bg-card"
            aria-label="Öncelik süzgeci"
            value={priority}
            onChange={(e) => setPriority(e.target.value as Priority | '')}
          >
            <option value="">Tüm öncelikler</option>
            <option value="HIGH">Yüksek</option>
            <option value="NORMAL">Normal</option>
            <option value="LOW">Düşük</option>
          </NativeSelect>
        </div>
        <Button
          className="bar-new-board bg-card"
          variant="outline"
          type="button"
          onClick={() => setModal('board')}
        >
          <Plus />
          Yeni pano
        </Button>
        <Button
          className="bar-new-task"
          type="button"
          disabled={!columns.length}
          onClick={() => newCard(columns[0].id)}
        >
          <Plus />
          Yeni görev
        </Button>
      </header>
      {!modal && <Notice error={error} clear={() => setError('')} />}
      {board && filtered && shown === 0 && all.length > 0 && (
        <p className="board-note" role="status">
          Aramaya ya da önceliğe uyan görev yok.
          <Button
            variant="link"
            size="sm"
            type="button"
            onClick={() => {
              setSearch('');
              setPriority('');
            }}
          >
            Süzgeci temizle
          </Button>
        </p>
      )}
      {loading ? (
        <BoardSkeleton />
      ) : !board ? (
        <Empty>
          <strong>Henüz pano yok</strong>
          Görevleri sütunlara dizmek için ilk panonu oluştur.
          <Button type="button" onClick={() => setModal('board')}>
            <Plus />
            Yeni pano
          </Button>
        </Empty>
      ) : (
        <div className="board">
          {columns.map((column) => {
            const cards = column.cards.filter(matches);
            const hovered = over?.column === column.id;
            return (
              <section
                key={column.id}
                className={'column' + (hovered ? ' drop-target' : '')}
                aria-label={column.name}
                onDragOver={(e) => dragOver(e, column.id)}
                onDragLeave={(e) => {
                  const box = e.currentTarget.getBoundingClientRect();
                  const inside =
                    e.clientX > box.left &&
                    e.clientX < box.right &&
                    e.clientY > box.top &&
                    e.clientY < box.bottom;
                  if (!inside) setOver(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = e.dataTransfer.getData('text/plain');
                  dragEnd();
                  if (all.some((c) => c.id === id) && !busy) void move(id, column.id);
                }}
              >
                <div className="column-head">
                  <h2>{column.name}</h2>
                  <span className="column-count">{column.cards.length}</span>
                  <Button
                    className="column-add size-7"
                    variant="ghost"
                    size="icon"
                    type="button"
                    aria-label={column.name + ' sütununa görev ekle'}
                    onClick={() => newCard(column.id)}
                  >
                    <Plus />
                  </Button>
                </div>
                <div className="column-cards">
                  {cards.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      data-card={card.id}
                      className={
                        'task-card' +
                        (dragging === card.id ? ' dragging' : '') +
                        (hovered && over?.card === card.id && dragging !== card.id
                          ? ' drop-before'
                          : '')
                      }
                      draggable={!busy}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', card.id);
                        requestAnimationFrame(() => setDragging(card.id));
                      }}
                      onDragEnd={dragEnd}
                      onDrop={(e) => {
                        // Dropping on a card inserts the dragged card before it.
                        e.preventDefault();
                        e.stopPropagation();
                        const id = e.dataTransfer.getData('text/plain');
                        dragEnd();
                        if (id === card.id || busy || !all.some((c) => c.id === id)) return;
                        const others = column.cards.filter((c) => c.id !== id);
                        void move(id, column.id, others.indexOf(card));
                      }}
                      onClick={() => {
                        setEditing(card);
                        setModal('card');
                      }}
                    >
                      <span className="task-title">{card.title}</span>
                      {card.description && <span className="task-desc">{card.description}</span>}
                      <span className="task-foot">
                        <span className="task-meta">
                          <span className={'tag tone-' + tone(card.label)}>{card.label}</span>
                          {card.priority === 'HIGH' && (
                            <span className="priority-high">
                              <ArrowUp size={13} />
                              Yüksek
                            </span>
                          )}
                          {card.priority === 'LOW' && (
                            <span>
                              <ArrowDown size={13} />
                              Düşük
                            </span>
                          )}
                          {card.dueDate && (
                            <span
                              className={
                                card.dueDate.slice(0, 10) < today && column.id !== lastColumn
                                  ? 'overdue'
                                  : undefined
                              }
                            >
                              <CalendarDays size={13} />
                              {date(card.dueDate)}
                            </span>
                          )}
                        </span>
                        {card.assignee && (
                          <span className="assignee" title={card.assignee}>
                            {card.assignee.slice(0, 2).toLocaleUpperCase('tr')}
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                  {hovered && !over?.card && <div className="drop-slot" />}
                  {!column.cards.length && !hovered && (
                    <p className="column-empty">Görev yok. Buraya sürükle ya da + ile ekle.</p>
                  )}
                </div>
              </section>
            );
          })}
          <div className="column-new">
            {addingColumn ? (
              <form
                className="column-form"
                onSubmit={addColumn}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setAddingColumn(false);
                }}
              >
                <Input
                  className="bg-card"
                  name="name"
                  aria-label="Yeni sütun adı"
                  placeholder="Yeni sütun adı"
                  required
                  maxLength={60}
                  autoFocus
                />
                <div className="column-form-actions">
                  <Button size="sm" disabled={busy}>
                    Sütun ekle
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    onClick={() => setAddingColumn(false)}
                  >
                    Vazgeç
                  </Button>
                </div>
              </form>
            ) : (
              <Button
                className="add-column"
                variant="ghost"
                type="button"
                onClick={() => setAddingColumn(true)}
              >
                <Plus />
                Sütun ekle
              </Button>
            )}
          </div>
        </div>
      )}
      {modal && (
        <Modal
          title={modal === 'board' ? 'Yeni pano' : editing ? 'Görev ayrıntıları' : 'Yeni görev'}
          close={() => setModal(null)}
        >
          <Notice error={error} clear={() => setError('')} />
          <form className="form" onSubmit={submit}>
            {modal === 'board' ? (
              <>
                <label className="field">
                  Pano adı
                  <Input name="name" required maxLength={100} autoFocus />
                </label>
                <label className="field">
                  Açıklama
                  <Textarea name="description" maxLength={500} />
                </label>
              </>
            ) : (
              <>
                <label className="field">
                  Başlık
                  <Input
                    name="title"
                    required
                    maxLength={160}
                    defaultValue={editing?.title}
                    autoFocus
                  />
                </label>
                <label className="field">
                  Açıklama
                  <Textarea
                    name="description"
                    maxLength={2000}
                    defaultValue={editing?.description}
                  />
                </label>
                <div className="form-grid">
                  <label className="field">
                    Sütun
                    {editing ? (
                      <NativeSelect
                        value={editing.columnId}
                        disabled={busy}
                        onChange={async (e) => {
                          await move(editing.id, e.target.value);
                        }}
                      >
                        {columns.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </NativeSelect>
                    ) : (
                      <NativeSelect value={target} onChange={(e) => setTarget(e.target.value)}>
                        {columns.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </NativeSelect>
                    )}
                  </label>
                  <label className="field">
                    Görevli
                    <Input name="assignee" maxLength={80} defaultValue={editing?.assignee} />
                  </label>
                  <label className="field">
                    Etiket
                    <Input
                      name="label"
                      required
                      maxLength={30}
                      defaultValue={editing?.label ?? 'Genel'}
                    />
                  </label>
                  <label className="field">
                    Öncelik
                    <NativeSelect name="priority" defaultValue={editing?.priority ?? 'NORMAL'}>
                      <option value="LOW">Düşük</option>
                      <option value="NORMAL">Normal</option>
                      <option value="HIGH">Yüksek</option>
                    </NativeSelect>
                  </label>
                  <label className="field">
                    Son tarih
                    <Input
                      name="dueDate"
                      type="date"
                      defaultValue={editing?.dueDate?.slice(0, 10)}
                    />
                  </label>
                </div>
                {editing && (
                  <p className="form-help">
                    Sütun seçilince görev hemen taşınır ve pencere kapanır.
                  </p>
                )}
              </>
            )}
            <div className="form-actions">
              {editing && modal === 'card' && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('Bu görev silinsin mi?'))
                      void mutate(() => api('/cards/' + editing.id, { method: 'DELETE' }));
                  }}
                >
                  <Trash2 />
                  Görevi sil
                </Button>
              )}
              <div className="form-submit">
                <Button type="button" variant="outline" onClick={() => setModal(null)}>
                  Vazgeç
                </Button>
                <Button disabled={busy}>
                  {busy ? 'Kaydediliyor…' : modal === 'board' ? 'Pano oluştur' : 'Kaydet'}
                </Button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </Shell>
  );
}
