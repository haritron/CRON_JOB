/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import Markdown from 'react-markdown';
import { X, Calendar, Clock, Terminal, AlertTriangle, ShieldCheck, Cpu, RefreshCw } from 'lucide-react';
import { JobRun } from '../types';

interface RunDetailsModalProps {
  run: JobRun | null;
  onClose: () => void;
  onTriggerAnalysis: (runId: string) => Promise<void>;
  isAnalyzing: boolean;
}

export default function RunDetailsModal({ run, onClose, onTriggerAnalysis, isAnalyzing }: RunDetailsModalProps) {
  if (!run) return null;

  const isSuccess = run.exitCode === 0;
  const isSlow = run.status === "slow";
  const isFailed = run.status === "failed";
  const thresholdFactor = run.durationMs > 1000 ? `${(run.durationMs / 1000).toFixed(2)}s` : `${run.durationMs.toFixed(1)}ms`;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fade-in animate-duration-150">
      <div 
        id="run-inspect-modal"
        className="bg-white rounded-2xl border border-slate-200 outline-none shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 bg-slate-50 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl border ${
              isSuccess 
                ? 'bg-emerald-50 text-emerald-600 border-emerald-100' 
                : isSlow 
                  ? 'bg-amber-50 text-amber-600 border-amber-100' 
                  : 'bg-rose-50 text-rose-600 border-rose-100'
            }`}>
              {isSuccess ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5 animate-bounce" />
              )}
            </div>
            <div>
              <span className="text-[10px] uppercase font-mono tracking-wider font-semibold text-slate-400">
                Execution Run Inspector
              </span>
              <h3 className="font-bold font-display text-slate-800 text-base leading-tight mt-0.5">
                {run.jobName}
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
          {/* Timeline and system metrics card */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl font-sans">
              <span className="text-xs text-slate-500 font-medium block">Timestamp Start</span>
              <span className="text-sm font-semibold text-slate-800 block mt-1 font-mono">
                {new Date(run.startTime).toLocaleDateString()} {new Date(run.startTime).toLocaleTimeString()}
              </span>
            </div>
            <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl font-sans">
              <span className="text-xs text-slate-500 font-medium block">Monotonic Duration</span>
              <span className="text-sm font-bold text-slate-900 block mt-1 font-mono">
                {thresholdFactor}
              </span>
            </div>
            <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl font-sans">
              <span className="text-xs text-slate-500 font-medium block">Subprocess Returns</span>
              <span className={`text-sm font-bold block mt-1 font-mono uppercase ${isSuccess ? 'text-emerald-600' : 'text-rose-600'}`}>
                {isSuccess ? `exit 0 (Success)` : `exit ${run.exitCode} (Failed)`}
              </span>
            </div>
          </div>

          {/* Subprocess console logs */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 font-sans">
              <Terminal className="w-4 h-4" /> Standard Output Stream
            </div>
            <pre className="bg-slate-950 text-slate-100 p-4 rounded-xl text-xs font-mono overflow-x-auto border border-slate-800 max-h-40 whitespace-pre-wrap select-text">
              {run.stdout || "System stdout stream: (No output statements recorded)"}
            </pre>
          </div>

          {run.stderr && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-500 font-sans">
                <AlertTriangle className="w-4 h-4" /> Standard Error / Exceptions
              </div>
              <pre className="bg-rose-950/70 text-rose-100 p-4 rounded-xl text-xs font-mono overflow-x-auto border border-rose-900 max-h-40 whitespace-pre-wrap select-text">
                {run.stderr}
              </pre>
            </div>
          )}

          {/* AI Remediation Expert Block */}
          {run.isAnomaly && (
            <div className="border border-blue-100 bg-blue-50/10 rounded-2xl p-6 flex flex-col gap-4 shadow-xs">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="p-1 px-2.2 bg-blue-600 rounded-lg text-white font-display text-xs font-bold tracking-wider animate-pulse">
                    AI SRE
                  </div>
                  <div>
                    <h4 className="text-sm font-bold font-display text-slate-900">
                      AI Observability Remediation
                    </h4>
                    <p className="text-[10px] text-slate-500 font-sans mt-0.5">
                      Plain-language diagnostic narration and technical recommendations
                    </p>
                  </div>
                </div>

                {/* Recalculate/Analyze option */}
                <button
                  disabled={isAnalyzing}
                  onClick={() => onTriggerAnalysis(run.id)}
                  className="text-xs bg-white text-blue-600 hover:text-blue-700 hover:bg-slate-100 border border-blue-200 shadow-xs py-1.5 px-3 rounded-lg flex items-center gap-1.5 font-medium disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                  <span>{run.analysis ? 'Re-Analyze' : 'Run Diagnostics'}</span>
                </button>
              </div>

              {/* Analysis output render */}
              {isAnalyzing ? (
                <div className="flex flex-col items-center justify-center py-10 text-slate-500 gap-2">
                  <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
                  <p className="text-xs shrink-0 font-medium">Invoking Deep AI Diagnostic Core...</p>
                  <p className="text-[10.5px] text-slate-400">Parsing system stderr telemetry and log streams</p>
                </div>
              ) : run.analysis ? (
                <div id="ai-analysis-render" className="prose prose-slate prose-xs max-w-none text-xs leading-relaxed text-slate-700 select-text">
                  <Markdown>{run.analysis}</Markdown>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center border border-dashed border-blue-200 bg-blue-50/20 rounded-xl py-6 text-center text-slate-600">
                  <AlertTriangle className="w-6 h-6 text-blue-500 mb-1.5" />
                  <p className="text-xs font-semibold">Remediation analysis pending trigger</p>
                  <p className="text-[10px] text-slate-400 mt-0.5 mb-3">
                    Analyze the process parameters using server-side AI intelligence models
                  </p>
                  <button
                    onClick={() => onTriggerAnalysis(run.id)}
                    className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium py-1.5 px-4 rounded-lg shadow-sm cursor-pointer"
                  >
                    Trigger AI Audit
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0 select-none">
          <button
            onClick={onClose}
            className="text-xs font-semibold bg-slate-200 hover:bg-slate-300 text-slate-700 py-2 px-5 rounded-lg cursor-pointer transition-colors"
          >
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
}
