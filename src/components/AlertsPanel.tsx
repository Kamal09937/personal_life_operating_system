import { useState } from 'react';
import { AlertTriangle, Info, X, BellRing } from 'lucide-react';
import type { ImportantAlert } from '@/lib/useImportantAlerts';

interface AlertsPanelProps {
  alerts: ImportantAlert[];
  onDismiss: () => void;
}

export function AlertsPanel({ alerts, onDismiss }: AlertsPanelProps) {
  const [expanded, setExpanded] = useState(true);

  if (alerts.length === 0) return null;

  const critical = alerts.filter((a) => a.severity === 'critical');
  const warning = alerts.filter((a) => a.severity === 'warning');
  const info = alerts.filter((a) => a.severity === 'info');

  return (
    <div className="fixed top-4 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] animate-fade-in">
      <div className="card shadow-lg border-red-200 dark:border-red-900/40 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-red-50 dark:bg-red-900/20 border-b border-red-100 dark:border-red-900/40">
          <div className="flex items-center gap-2">
            <BellRing size={16} className="text-red-500" />
            <span className="text-sm font-semibold">
              {alerts.length} Important Alert{alerts.length !== 1 ? 's' : ''}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setExpanded(!expanded)} className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/30 text-xs text-slate-500" title={expanded ? 'Collapse' : 'Expand'}>
              {expanded ? '−' : '+'}
            </button>
            <button onClick={onDismiss} className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/30" title="Dismiss">
              <X size={14} className="text-slate-500" />
            </button>
          </div>
        </div>
        {expanded && (
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {[...critical, ...warning, ...info].map((a) => (
              <div key={a.key} className="flex gap-2.5 px-4 py-3">
                {a.severity === 'critical' ? (
                  <AlertTriangle size={15} className="text-red-500 flex-shrink-0 mt-0.5" />
                ) : (
                  <Info size={15} className={`${a.severity === 'warning' ? 'text-amber-500' : 'text-sky-500'} flex-shrink-0 mt-0.5`} />
                )}
                <div className="min-w-0">
                  <p className={`text-xs font-medium ${a.severity === 'critical' ? 'text-red-600 dark:text-red-400' : ''}`}>{a.title}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{a.body}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
