/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Terminal, Activity, CheckCircle, AlertTriangle, XCircle, Clock } from 'lucide-react';
import { DashboardStats } from '../types';

interface StatsGridProps {
  stats: DashboardStats;
}

export default function StatsGrid({ stats }: StatsGridProps) {
  const cards = [
    {
      id: "stats-total-jobs",
      title: "Monitored Jobs",
      value: stats.totalJobs,
      subtitle: "Active cron configurations",
      icon: Terminal,
      color: "text-slate-600 bg-slate-100 border-slate-200",
    },
    {
      id: "stats-total-runs",
      title: "Total Executions",
      value: stats.totalRuns,
      subtitle: "Chronological processes captured",
      icon: Activity,
      color: "text-blue-600 bg-blue-50 border-blue-100",
    },
    {
      id: "stats-success-rate",
      title: "Success Rate",
      value: `${stats.successRate}%`,
      subtitle: "Zero exit code completion",
      icon: CheckCircle,
      color: stats.successRate > 90 
        ? "text-emerald-600 bg-emerald-50 border-emerald-100" 
        : "text-amber-600 bg-amber-50 border-amber-100",
    },
    {
      id: "stats-slow-runs",
      title: "Threshold Overruns",
      value: stats.slowRunsCount,
      subtitle: "Duration > 3x average",
      icon: AlertTriangle,
      color: stats.slowRunsCount > 0 
        ? "text-amber-600 bg-amber-50 border-amber-100" 
        : "text-slate-400 bg-slate-50 border-slate-100",
    },
    {
      id: "stats-failed-runs",
      title: "Subprocess Failures",
      value: stats.failedRunsCount,
      subtitle: "Non-zero exit codes",
      icon: XCircle,
      color: stats.failedRunsCount > 0 
        ? "text-rose-600 bg-rose-50 border-rose-100 ring-2 ring-rose-100" 
        : "text-slate-400 bg-slate-50 border-slate-100",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.id}
            id={card.id}
            className={`p-5 rounded-2xl border bg-white flex flex-col justify-between shadow-sm transition-all duration-200 hover:shadow-md ${card.color}`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500 font-sans">
                {card.title}
              </span>
              <div className="p-2 rounded-xl border bg-white/80 shadow-xs">
                <Icon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-bold font-display text-slate-900 tracking-tight">
                {card.value}
              </span>
              <p className="text-xs text-slate-500 mt-1 font-sans">
                {card.subtitle}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
