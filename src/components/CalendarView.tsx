import { useMemo, useState, useEffect } from 'react';
import { Plus, ChevronLeft, ChevronRight, Trash2, Edit3, Calendar as CalIcon, Clock, Bell, BellRing, X } from 'lucide-react';
import { useCrud } from '@/lib/useCrud';
import type { EventItem, Recurring } from '@/lib/types';
import { fmtDate, isoFromMonth, todayISO } from '@/lib/helpers';
import { Modal } from '@/components/Modal';
import { EmptyState } from '@/components/Feedback';

const RECURRING: Recurring[] = ['None', 'Daily', 'Weekly', 'Monthly', 'Yearly'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarView() {
  const { items: events, loading, insert, update, remove } = useCrud<EventItem>('events', 'event_date');
  const [viewDate, setViewDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(todayISO());
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<EventItem | null>(null);
  const [showPermBanner, setShowPermBanner] = useState(false);

  useEffect(() => {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'default') setShowPermBanner(true);
  }, []);

  const enableNotifications = () => {
    if (typeof Notification === 'undefined') return;
    Notification.requestPermission().then((perm) => {
      setShowPermBanner(perm !== 'granted');
    });
  };

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const eventsByDate = useMemo(() => {
    const map: Record<string, EventItem[]> = {};
    for (const e of events) {
      const key = e.event_date;
      if (!map[key]) map[key] = [];
      map[key].push(e);
    }
    return map;
  }, [events]);

  const dayEvents = eventsByDate[selectedDate] ?? [];

  const prevMonth = () => setViewDate(new Date(year, month - 1, 1));
  const nextMonth = () => setViewDate(new Date(year, month + 1, 1));
  const goToday = () => { setViewDate(new Date()); setSelectedDate(todayISO()); };

  const openNew = () => { setEditing(null); setShowForm(true); };
  const openEdit = (e: EventItem) => { setEditing(e); setShowForm(true); };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Schedule events and track upcoming activities</p>
        </div>
        <button onClick={openNew} className="btn-primary">
          <Plus size={16} /> New Event
        </button>
      </div>

      {showPermBanner && (
        <div className="card p-4 flex items-center gap-3 border-sky-200 dark:border-sky-900/50 bg-sky-50 dark:bg-sky-900/20">
          <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-900/40 flex items-center justify-center flex-shrink-0">
            <BellRing size={18} className="text-sky-600 dark:text-sky-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">Enable event reminders</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Get notified when your scheduled events are coming up.</p>
          </div>
          <button onClick={enableNotifications} className="btn-primary text-xs px-3 py-2">Enable</button>
          <button onClick={() => setShowPermBanner(false)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700">
            <X size={16} className="text-slate-400" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Calendar grid */}
        <div className="lg:col-span-2 card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">
              {viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </h2>
            <div className="flex items-center gap-1">
              <button onClick={prevMonth} className="btn-ghost p-2"><ChevronLeft size={18} /></button>
              <button onClick={goToday} className="btn-secondary text-xs px-3">Today</button>
              <button onClick={nextMonth} className="btn-ghost p-2"><ChevronRight size={18} /></button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 mb-1">
            {WEEKDAYS.map((d) => (
              <div key={d} className="text-center text-[11px] font-semibold text-slate-400 uppercase py-1">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstDay }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const dateStr = isoFromMonth(year, month, day);
              const isToday = dateStr === todayISO();
              const isSelected = dateStr === selectedDate;
              const hasEvents = (eventsByDate[dateStr]?.length ?? 0) > 0;
              return (
                <button
                  key={day}
                  onClick={() => setSelectedDate(dateStr)}
                  className={`aspect-square rounded-lg flex flex-col items-center justify-center text-sm transition-all relative
                    ${isSelected ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-bold' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}
                    ${isToday && !isSelected ? 'ring-2 ring-sky-500' : ''}`}
                >
                  <span>{day}</span>
                  {hasEvents && (
                    <div className={`w-1 h-1 rounded-full mt-0.5 ${isSelected ? 'bg-white dark:bg-slate-900' : 'bg-sky-500'}`} />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Day events panel */}
        <div className="card p-5">
          <h3 className="font-semibold text-sm mb-1">{fmtDate(selectedDate)}</h3>
          <p className="text-xs text-slate-400 mb-4">{dayEvents.length} event{dayEvents.length !== 1 ? 's' : ''}</p>

          {loading ? (
            <p className="text-sm text-slate-400 text-center py-8">Loading...</p>
          ) : dayEvents.length === 0 ? (
            <EmptyState icon={CalIcon} title="No events" message="No events scheduled for this day." />
          ) : (
            <div className="space-y-2">
              {dayEvents.map((e) => (
                <div key={e.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 group">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{e.title}</p>
                      {e.description && <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{e.description}</p>}
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        {e.start_time && (
                          <span className="text-[11px] text-slate-500 flex items-center gap-1">
                            <Clock size={11} /> {e.start_time}{e.end_time ? ` – ${e.end_time}` : ''}
                          </span>
                        )}
                        {e.recurring !== 'None' && <span className="text-[11px] text-sky-500">↻ {e.recurring}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
                      <button onClick={() => openEdit(e)} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700">
                        <Edit3 size={13} className="text-slate-400" />
                      </button>
                      <button onClick={() => remove(e.id)} className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-900/20">
                        <Trash2 size={13} className="text-red-400" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showForm && (
        <EventForm
          event={editing}
          defaultDate={selectedDate}
          onClose={() => setShowForm(false)}
          onSave={async (data) => {
            if (editing) await update(editing.id, data);
            else await insert(data);
            setShowForm(false);
          }}
        />
      )}

    </div>
  );
}

function EventForm({ event, defaultDate, onClose, onSave }: {
  event: EventItem | null;
  defaultDate: string;
  onClose: () => void;
  onSave: (data: Partial<EventItem>) => Promise<void>;
}) {
  const [title, setTitle] = useState(event?.title ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [eventDate, setEventDate] = useState(event?.event_date ?? defaultDate);
  const [startTime, setStartTime] = useState(event?.start_time ?? '');
  const [endTime, setEndTime] = useState(event?.end_time ?? '');
  const [reminderTime, setReminderTime] = useState(event?.reminder_time ?? '');
  const [recurring, setRecurring] = useState<Recurring>(event?.recurring ?? 'None');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        event_date: eventDate,
        start_time: startTime || null,
        end_time: endTime || null,
        reminder_time: reminderTime || null,
        recurring,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={event ? 'Edit Event' : 'New Event'} size="lg">
      <div className="space-y-4">
        <div>
          <label className="label">Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event title" className="input" autoFocus />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Add details..." rows={3} className="input resize-y" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Date</label>
            <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">Recurring</label>
            <select value={recurring} onChange={(e) => setRecurring(e.target.value as Recurring)} className="input">
              {RECURRING.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Start Time</label>
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="input" />
          </div>
          <div>
            <label className="label">End Time</label>
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="input" />
          </div>
          <div className="col-span-2">
            <label className="label">Reminder Time</label>
            <input type="time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} className="input" />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={saving || !title.trim()}>
            {saving ? 'Saving...' : event ? 'Save Changes' : 'Create Event'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
