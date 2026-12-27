import { Activity, CheckCircle2, PhoneCall, AlertTriangle } from 'lucide-react';

export default function ManagerDashboard({ history }) {
  const totalCalls = history.length;
  const handoffCount = history.filter((c) => c.handoff).length;
  const resolvedCount = history.filter((c) => c.resolution_status === 'RESOLVED' || c.resolved === true).length;
  const followUpCount = history.filter((c) => c.handoff || !c.resolved).length;
  const resolvedPct = totalCalls > 0 ? Math.round((resolvedCount / totalCalls) * 100) : 0;

  let topIntent = '—';
  if (totalCalls > 0) {
    const counts = {};
    for (const call of history) {
      const key = call.intent || 'General Inquiry';
      counts[key] = (counts[key] || 0) + 1;
    }
    topIntent = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
  }

  const cards = [
    {
      label: 'Total Calls',
      value: String(totalCalls),
      sub: totalCalls === 1 ? '1 session logged' : `${totalCalls} sessions logged`,
      icon: PhoneCall,
      accent: 'text-slate-100',
      iconColor: 'text-gunmetal',
      dotColor: 'bg-gunmetal',
    },
    {
      label: 'Resolved %',
      value: totalCalls > 0 ? `${resolvedPct}%` : '—',
      sub: totalCalls > 0 ? `${resolvedCount} of ${totalCalls} resolved by Aria` : 'No completed calls yet',
      icon: CheckCircle2,
      accent: resolvedPct >= 70 || totalCalls === 0 ? 'text-emerald-400' : 'text-amber-400',
      iconColor: 'text-emerald-400',
      dotColor: 'bg-emerald-400',
    },
    {
      label: 'Top Intent / Reason',
      value: topIntent,
      sub: totalCalls > 0 ? 'Most frequent call topic' : 'Awaiting call data',
      icon: Activity,
      accent: 'text-slate-100',
      iconColor: 'text-amber-400',
      dotColor: 'bg-amber-400',
      compact: true,
    },
    {
      label: 'Handed-off / Follow-up',
      value: String(followUpCount),
      sub: handoffCount > 0 ? `${handoffCount} escalated to human` : followUpCount > 0 ? 'Needs follow-up' : 'All clear so far',
      icon: AlertTriangle,
      accent: followUpCount > 0 ? 'text-crimson' : 'text-slate-100',
      iconColor: followUpCount > 0 ? 'text-crimson' : 'text-gunmetal',
      dotColor: followUpCount > 0 ? 'bg-crimson' : 'bg-gunmetal',
    },
  ];

  return (
    <section aria-label="Manager dashboard KPIs" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="bg-surface border border-gunmetal/15 rounded-xl px-4 py-3.5 flex flex-col justify-between gap-2 transition-colors hover:border-gunmetal/30"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-gunmetal">
                {card.label}
              </span>
              <Icon className={`w-4 h-4 shrink-0 ${card.iconColor}`} />
            </div>
            <div className="flex flex-col gap-0.5">
              <span
                className={`font-semibold tracking-tight tabular-nums truncate ${
                  card.compact ? 'text-base sm:text-lg leading-7' : 'text-2xl leading-none'
                } ${card.accent}`}
                title={card.value}
              >
                {card.value}
              </span>
              <span className="text-[11px] text-gunmetal/80 truncate">{card.sub}</span>
            </div>
          </div>
        );
      })}
    </section>
  );
}
