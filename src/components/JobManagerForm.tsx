/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { X, Save, Terminal, Calendar, Layers, ShieldAlert } from 'lucide-react';
import { CronJob } from '../types';

interface JobManagerFormProps {
  onClose: () => void;
  onSubmit: (jobData: Omit<CronJob, 'historicalAverageMs'>) => Promise<void>;
}

export default function JobManagerForm({ onClose, onSubmit }: JobManagerFormProps) {
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [command, setCommand] = useState('');
  const [schedule, setSchedule] = useState('*/15 * * * *');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Auto sanitize ID from Name format
  const handleNameChange = (val: string) => {
    setName(val);
    // Convert to machine readable id: spaces/dots to underscores
    const computedId = val
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s_-]/g, '')
      .replace(/[\s.-]+/g, '_');
    setId(computedId);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !id || !command || !schedule) {
      setErrorMsg("Please complete all required fields (Name, Command, Schedule).");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await onSubmit({
        id,
        name,
        command,
        schedule,
        description
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to submit new job registry.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in animate-duration-150">
      <form
        onSubmit={handleFormSubmit}
        id="job-register-form"
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-slate-100 rounded-xl text-slate-800 border border-slate-200">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold font-display text-slate-800 text-base leading-tight">
                Register Scheduled Cron Job
              </h3>
              <p className="text-xs text-slate-500 font-sans mt-0.5">
                Register standard system shell automation processes
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Fields */}
        <div className="p-6 overflow-y-auto flex flex-col gap-4 font-sans max-h-[70vh]">
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs p-3 rounded-xl flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Job Name */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
              Job Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Daily Sync Log Pruner"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              className="border border-slate-200 bg-slate-5/50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 rounded-lg p-2.5 text-xs text-slate-800 outline-none w-full transition-colors"
            />
          </div>

          {/* Computed Identifier ID */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
              Machine Identifier ID (Auto-computed)
            </label>
            <input
              type="text"
              readOnly
              disabled
              value={id}
              className="border border-slate-200 bg-slate-100 cursor-not-allowed rounded-lg p-2.5 text-xs font-mono text-slate-500 outline-none w-full"
            />
          </div>

          {/* Target Command */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1">
              Target Shell Command <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                required
                placeholder="e.g. ping google.com"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                className="border border-slate-200 bg-slate-5/50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 rounded-lg p-2.5 pl-9 text-xs font-mono text-slate-800 outline-none w-full transition-colors"
              />
              <Terminal className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            </div>
            <p className="text-[10px] text-slate-400">
              The exact shell script or system runner prepended to the monitor executable context
            </p>
          </div>

          {/* Schedule Rule */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1">
              Standard Crontab Notation <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                type="text"
                required
                placeholder="e.g. 0 2 * * * or */30 * * * *"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                className="border border-slate-200 bg-slate-5/50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 rounded-lg p-2.5 pl-9 text-xs font-mono text-slate-800 outline-none w-full transition-colors"
              />
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            </div>
            <p className="text-[10px] text-slate-400">
              Standard Unix scheduling pattern mapping minutes, hours, days-of-month, month, days-of-week
            </p>
          </div>

          {/* Description */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
              Schedule Description / Purpose
            </label>
            <textarea
              placeholder="Provide system operations notes, ownership groups, or dependency details..."
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="border border-slate-200 bg-slate-5/50 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 rounded-lg p-2.5 text-xs text-slate-800 outline-none w-full transition-colors resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0 select-none">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-700 py-2 px-4 rounded-lg cursor-pointer transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white py-2 px-5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSubmitting ? 'Registering...' : 'Save Schedule'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
