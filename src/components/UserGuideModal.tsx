import { X, HelpCircle, Terminal, Play, FileSearch, Trash2, RefreshCw, BarChart2, Activity, Settings, CheckCircle2, AlertCircle } from 'lucide-react';

interface UserGuideModalProps {
  onClose: () => void;
}

export default function UserGuideModal({ onClose }: UserGuideModalProps) {
  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between p-5 bg-gradient-to-r from-blue-700 to-indigo-800 text-white shrink-0">
          <div className="flex items-center gap-3">
            <HelpCircle className="w-7 h-7 text-blue-100" />
            <div>
              <h2 className="text-xl font-bold font-display">Complete Beginner's Walkthrough</h2>
              <p className="text-sm text-blue-100 opacity-90">Your step-by-step guide to running your first real-time job</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/20 transition-colors cursor-pointer text-blue-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-0 overflow-y-auto flex flex-col text-slate-700 font-sans bg-slate-50">
          
          <div className="max-w-3xl mx-auto w-full p-6 lg:p-8 flex flex-col gap-10">
            
            {/* Intro */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm text-[15px] leading-relaxed">
              Welcome to the <strong>Cron-Job Health Observability Engine</strong>! Since you are completely new to this, we will walk through every single section of the page and create your very first background job together. By the end of this guide, you will be a pro.
            </div>

            {/* PART 1 */}
            <section className="flex flex-col gap-4">
              <h3 className="text-2xl font-bold text-slate-900 border-b border-slate-200 pb-3 flex items-center gap-2">
                <BarChart2 className="w-6 h-6 text-indigo-500" />
                Part 1: Understanding Your Dashboard
              </h3>
              <p className="text-[15px] mb-2">Right now, your dashboard might be empty. Let's look at the sections on your screen:</p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                  <h4 className="font-bold text-slate-800 mb-3 border-b border-slate-100 pb-2">The Global Header (Top Right)</h4>
                  <ul className="text-sm space-y-3">
                    <li className="flex items-start gap-2">
                      <RefreshCw className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                      <span><strong>Sync:</strong> Clicking this manually refreshes your screen to pull the absolute latest data from the database.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Trash2 className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                      <span><strong>Prune Logs:</strong> If your execution history at the bottom gets too long, clicking this will permanently delete all your past run records. (It doesn't delete your job settings, just the history!)</span>
                    </li>
                  </ul>
                </div>

                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                  <h4 className="font-bold text-slate-800 mb-3 border-b border-slate-100 pb-2">The Statistics Cards (Top Row)</h4>
                  <ul className="text-sm space-y-2 list-disc pl-5">
                    <li><strong>Monitored Jobs:</strong> How many automated tasks you have registered.</li>
                    <li><strong>Total Executions:</strong> How many total times your tasks have run.</li>
                    <li><strong>Success Rate:</strong> The percentage of times your tasks completed without any errors.</li>
                    <li><strong>Threshold Overruns:</strong> How many times a task took suspiciously long to finish.</li>
                    <li><strong>Subprocess Failures:</strong> How many times a task completely crashed or threw an error.</li>
                  </ul>
                </div>
              </div>
            </section>

            {/* PART 2 */}
            <section className="flex flex-col gap-4">
              <h3 className="text-2xl font-bold text-slate-900 border-b border-slate-200 pb-3 flex items-center gap-2">
                <Settings className="w-6 h-6 text-emerald-500" />
                Part 2: Let's Create Your First Job!
              </h3>
              <p className="text-[15px]">We are going to create a safe, simple job that checks if your computer is connected to the internet. We will use the <code>ping</code> command, which simply sends a quick message to Google's servers and waits for a reply.</p>
              
              <div className="flex flex-col gap-3 mt-2">
                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex gap-4 items-start">
                  <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold shrink-0">1</div>
                  <div>
                    <h4 className="font-bold text-slate-800">Open the Job Registration Form</h4>
                    <p className="text-sm text-slate-600 mt-1">Look at the middle-right of your screen for a dark button that says <strong>+ Register Job</strong>. Click it.</p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex gap-4 items-start">
                  <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold shrink-0">2</div>
                  <div className="w-full">
                    <h4 className="font-bold text-slate-800">Fill Out the Form</h4>
                    <p className="text-sm text-slate-600 mt-1 mb-3">A popup will appear. Fill it out exactly like this:</p>
                    <div className="bg-slate-50 p-3 rounded border border-slate-100 text-sm font-mono flex flex-col gap-2">
                      <div><strong className="text-slate-500 mr-2">Job Name:</strong> Network Connection Test</div>
                      <div><strong className="text-slate-500 mr-2">Target Shell Command:</strong> ping -n 4 google.com</div>
                      <div><strong className="text-slate-500 mr-2">Standard Crontab Notation:</strong> */15 * * * *</div>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm flex gap-4 items-start">
                  <div className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold shrink-0">3</div>
                  <div>
                    <h4 className="font-bold text-slate-800">Save the Job</h4>
                    <p className="text-sm text-slate-600 mt-1">Click the black <strong>Save Schedule</strong> button at the bottom of the popup.</p>
                    <div className="mt-3 flex items-center gap-2 text-emerald-600 text-sm font-bold bg-emerald-50 py-1.5 px-3 rounded-md border border-emerald-100 inline-flex">
                      <CheckCircle2 className="w-4 h-4" />
                      Congratulations! You will now see a new Job Card appear!
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* PART 3 */}
            <section className="flex flex-col gap-4">
              <h3 className="text-2xl font-bold text-slate-900 border-b border-slate-200 pb-3 flex items-center gap-2">
                <Activity className="w-6 h-6 text-purple-500" />
                Part 3: Running Your Job & Viewing Results
              </h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-2">
                <div>
                  <h4 className="font-bold text-lg text-slate-800 mb-3 flex items-center gap-2">
                    <Play className="w-5 h-5 text-emerald-500" /> Executing the Command
                  </h4>
                  <ul className="text-sm space-y-3 list-decimal pl-5">
                    <li>Look at your new <code>Network Connection Test</code> card.</li>
                    <li>At the bottom of the card, click the green <strong>Execute</strong> button.</li>
                    <li>Wait about 3-4 seconds. Your computer is currently pinging Google in the background!</li>
                    <li>Once it finishes, a green success message will appear at the top of the screen.</li>
                  </ul>
                </div>

                <div>
                  <h4 className="font-bold text-lg text-slate-800 mb-3 flex items-center gap-2">
                    <FileSearch className="w-5 h-5 text-purple-500" /> Viewing the Logs
                  </h4>
                  <ul className="text-sm space-y-3 list-decimal pl-5">
                    <li>Scroll down to the bottom of the page to the <strong>Chronological Process Logbook Registry</strong>.</li>
                    <li>You will see a brand new row representing the run you just triggered.</li>
                    <li>Click the white <strong>Inspect logs</strong> button on the right side of that row.</li>
                    <li>A popup will appear showing you the <em>actual, real terminal output</em> from your ping command!</li>
                  </ul>
                </div>
              </div>

              <div className="mt-4 bg-amber-50 p-5 rounded-xl border border-amber-200 flex gap-3 items-start">
                <AlertCircle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-amber-900">What happens if a command fails?</h4>
                  <p className="text-sm text-amber-800 mt-1 leading-relaxed">
                    If you ever type a command incorrectly (for example, <code>pingg google.com</code>), the application will catch the error, mark it as a <strong>Failure</strong> in red, and the AI will automatically tell you that you misspelled the command when you click "Inspect Logs"! Try it out!
                  </p>
                </div>
              </div>

            </section>

          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 bg-white flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-8 py-2.5 bg-slate-900 text-white font-semibold rounded-lg hover:bg-slate-800 transition-colors cursor-pointer shadow-md"
          >
            Close Guide and Get Started
          </button>
        </div>
      </div>
    </div>
  );
}
