/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Play, Flame, AlertCircle, RefreshCw, Trash2, Calendar, Clipboard, Settings } from 'lucide-react';
import { CronJob } from '../types';

interface JobCardListProps {
  jobs: CronJob[];
  selectedJob: CronJob | null;
  onSelectJob: (job: CronJob | null) => void;
  onTriggerJob: (jobId: string) => Promise<void>;
  onDeleteJob: (jobId: string) => Promise<void>;
  onOpenAddJobModal: () => void;
}

export default function JobCardList({
  jobs,
  selectedJob,
  onSelectJob,
  onTriggerJob,
  onDeleteJob,
  onOpenAddJobModal
}: JobCardListProps) {
  const [triggeringJobId, setTriggeringJobId] = useState<string | null>(null);

  const handleTrigger = async (jobId: string) => {
    setTriggeringJobId(jobId);
    try {
      await onTriggerJob(jobId);
    } finally {
      setTriggeringJobId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* List Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 font-sans">
            Configured Cron Schedules ({jobs.length})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Select a job to filter metrics, or trigger live executions through shell subprocess gates
          </p>
        </div>
        <button
          onClick={onOpenAddJobModal}
          className="text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white py-1.5 px-3.5 rounded-lg shadow-sm transition-colors cursor-pointer"
        >
          + Register Job
        </button>
      </div>

      {/* Grid of Jobs - Scrollable container on desktop to prevent UI collapse */}
      <div className="lg:max-h-[440px] lg:overflow-y-auto lg:pr-2 scrollbar-thin scrollbar-thumb-slate-200">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
          {jobs.map((job) => {
            const isSelected = selectedJob?.id === job.id;
            const isTriggering = triggeringJobId === job.id;

            return (
              <div
                key={job.id}
                className={`rounded-xl border p-5 flex flex-col justify-between transition-all duration-200 shadow-sm bg-white hover:shadow-md ${
                  isSelected 
                    ? 'border-blue-500 ring-1 ring-blue-500 bg-blue-50/5' 
                    : 'border-slate-200'
                }`}
              >
                {/* Job Details */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div 
                      onClick={() => onSelectJob(isSelected ? null : job)}
                      className="cursor-pointer group flex-1"
                    >
                      <h4 className="font-bold text-slate-900 font-display group-hover:text-blue-600 transition-colors">
                        {job.name}
                      </h4>
                      <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md mt-1 block truncate max-w-full" title={job.id}>
                        ID: {job.id}
                      </span>
                    </div>

                    <button
                      onClick={() => onDeleteJob(job.id)}
                      className="p-1 rounded text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Prune job and histories"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 font-sans leading-relaxed line-clamp-2">
                    {job.description || "No manual description provided for this job config."}
                  </p>

                  {/* Crontab & Command badges */}
                  <div className="flex flex-col gap-1.5 mt-2 bg-slate-50 p-2.5 rounded-lg border border-slate-100 font-mono text-[10.5px]">
                    <div className="flex items-center gap-1.5 text-slate-700">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      <span>Cron: </span>
                      <span className="font-semibold text-slate-900 bg-slate-200/60 px-1.5 py-0.5 rounded whitespace-nowrap truncate max-w-[150px]" title={job.schedule}>
                        {job.schedule}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-700 overflow-hidden">
                      <Clipboard className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Run: </span>
                      <span className="truncate text-slate-950 font-semibold" title={job.command}>
                        {job.command}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Execution Controls & Baseline stats */}
                <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col gap-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono select-none">
                    <span>Baseline Mean:</span>
                    <span className="font-bold text-slate-800">{job.historicalAverageMs} ms</span>
                  </div>

                  {/* Subprocess Trigger Matrix */}
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      disabled={isTriggering}
                      onClick={() => handleTrigger(job.id)}
                      className="text-[10px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 py-1.5 px-2 rounded-lg border border-emerald-200 flex items-center justify-center gap-1 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {isTriggering ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                      <span>Execute</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
