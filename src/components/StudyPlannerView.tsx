import React, { useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { requestStudyPlan } from '../services/api';
import type { StudyPlanDifficulty, StudyPlanResult } from '../types/study';

interface StudyPlannerViewProps {
  activePlan: StudyPlanResult | null;
  completedSessionIds: string[];
  onSavePlan: (plan: StudyPlanResult) => void;
  onToggleSession: (sessionId: string) => void;
}

function getDefaultExamDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return date.toISOString().split('T')[0];
}

export const StudyPlannerView: React.FC<StudyPlannerViewProps> = ({
  activePlan,
  completedSessionIds,
  onSavePlan,
  onToggleSession,
}) => {
  const [subjectInput, setSubjectInput] = useState('');
  const [subjects, setSubjects] = useState<string[]>(['Organic Chemistry', 'Calculus II']);
  const [topics, setTopics] = useState(
    'Reaction mechanisms, stereochemistry, integration by parts, Taylor series'
  );
  const [examDate, setExamDate] = useState(getDefaultExamDate);
  const [dailyHours, setDailyHours] = useState(3);
  const [difficulty, setDifficulty] = useState<StudyPlanDifficulty>('moderate');

  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAddSubject = () => {
    const trimmed = subjectInput.trim();
    if (!trimmed) return;
    if (!subjects.includes(trimmed)) {
      setSubjects((prev) => [...prev, trimmed]);
    }
    setSubjectInput('');
  };

  const handleRemoveSubject = (target: string) => {
    setSubjects((prev) => prev.filter((s) => s !== target));
  };

  const handleGeneratePlan = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);

    const effectiveSubjects = subjectInput.trim()
      ? Array.from(new Set([...subjects, subjectInput.trim()]))
      : subjects;

    if (effectiveSubjects.length === 0) {
      setError('Please add at least one subject.');
      return;
    }
    if (topics.trim().length < 3) {
      setError('Please describe the topics or chapters you need to cover.');
      return;
    }

    setIsGenerating(true);
    try {
      if (subjectInput.trim()) {
        setSubjects(effectiveSubjects);
        setSubjectInput('');
      }
      const plan = await requestStudyPlan({
        subjects: effectiveSubjects,
        topics: topics.trim(),
        examDate,
        dailyHours,
        difficulty,
      });
      onSavePlan(plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate study schedule.');
    } finally {
      setIsGenerating(false);
    }
  };

  const sessionTypeStyles: Record<
    'study' | 'break' | 'revision' | 'practice',
    { label: string; badgeClass: string }
  > = {
    study: { label: 'Deep Study', badgeClass: 'text-indigo-300' },
    break: { label: 'Break', badgeClass: 'text-slate-400' },
    revision: { label: 'Revision', badgeClass: 'text-violet-300' },
    practice: { label: 'Practice', badgeClass: 'text-blue-300' },
  };

  const totalSessions = activePlan
    ? activePlan.days.reduce((acc, d) => acc + d.sessions.length, 0)
    : 0;
  const completedCount = completedSessionIds.length;
  const progressPercent =
    totalSessions > 0 ? Math.round((completedCount / totalSessions) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-bold text-white">Study Plan Generator</h2>
        <p className="text-sm text-slate-400">
          Build a structured daily schedule tailored to your subjects, exam date, available hours,
          and study intensity — with built-in breaks and revision blocks.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Form Panel */}
        <form
          onSubmit={handleGeneratePlan}
          className="xl:col-span-4 glass-panel rounded-2xl p-5 sm:p-6 space-y-5 h-fit"
        >
          <div className="space-y-2">
            <label htmlFor="subject-input" className="block text-xs font-medium text-slate-300">
              Subjects
            </label>
            <div className="flex gap-2">
              <input
                id="subject-input"
                type="text"
                value={subjectInput}
                onChange={(e) => setSubjectInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubject();
                  }
                }}
                placeholder="Add a subject..."
                className="min-w-0 flex-1 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={handleAddSubject}
                aria-label="Add subject"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            {subjects.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {subjects.map((sub) => (
                  <span
                    key={sub}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/70 px-2.5 py-1 text-xs text-slate-200"
                  >
                    <span>{sub}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSubject(sub)}
                      aria-label={`Remove ${sub}`}
                      className="text-slate-400 hover:text-rose-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="plan-topics" className="block text-xs font-medium text-slate-300">
              Key Topics & Chapters
            </label>
            <textarea
              id="plan-topics"
              rows={4}
              value={topics}
              onChange={(e) => setTopics(e.target.value)}
              placeholder="List chapters, weak areas, or specific exam modules..."
              className="w-full resize-y rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="exam-date" className="block text-xs font-medium text-slate-300">
                Examination Date
              </label>
              <input
                id="exam-date"
                type="date"
                value={examDate}
                min={new Date().toISOString().split('T')[0]}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="daily-hours" className="font-medium text-slate-300">
                  Daily Hours
                </label>
                <span className="font-mono text-indigo-300 tabular-nums">{dailyHours} hrs</span>
              </div>
              <input
                id="daily-hours"
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={dailyHours}
                onChange={(e) => setDailyHours(Number(e.target.value))}
                className="w-full accent-indigo-500 mt-2"
              />
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-300">Schedule Intensity</span>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-900/80 p-1 border border-slate-800">
              {(['light', 'moderate', 'intensive'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setDifficulty(level)}
                  className={`rounded-lg px-2.5 py-2 text-xs font-medium capitalize transition-colors ${
                    difficulty === level
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={isGenerating}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Building Personalized Plan...</span>
              </>
            ) : (
              <>
                <CalendarDays className="h-4 w-4" />
                <span>{activePlan ? 'Regenerate Study Plan' : 'Generate Study Plan'}</span>
              </>
            )}
          </button>
        </form>

        {/* Schedule Timeline Output */}
        <div className="xl:col-span-8 space-y-5">
          {isGenerating ? (
            <div className="glass-panel rounded-2xl p-8 flex min-h-[420px] flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
              <p className="text-sm font-medium text-slate-200">
                Designing your daily schedule with breaks & spaced revision...
              </p>
            </div>
          ) : activePlan ? (
            <>
              {/* Plan Summary Header */}
              <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="text-xs text-indigo-300 capitalize">
                      Exam {activePlan.examDate} · {activePlan.daysRemaining} days remaining ·{' '}
                      {activePlan.dailyHours} hrs/day · {activePlan.difficulty}
                    </div>
                    <h3 className="font-display text-xl font-bold text-white">
                      {activePlan.planTitle}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleGeneratePlan()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Regenerate</span>
                  </button>
                </div>

                <p className="text-sm text-slate-300 leading-relaxed">{activePlan.summary}</p>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
                    <span>Schedule Completion</span>
                    <span className="font-mono text-indigo-300">
                      {completedCount}/{totalSessions} blocks ({progressPercent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-blue-500 transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Day-by-Day Cards */}
              <div className="space-y-4">
                {activePlan.days.map((day) => (
                  <div
                    key={day.dayNumber}
                    className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-col gap-1 border-b border-slate-800/80 pb-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-semibold text-indigo-300 tabular-nums">
                          Day {day.dayNumber}
                        </span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <h4 className="font-display text-base font-semibold text-white">
                          {day.focusTheme}
                        </h4>
                      </div>
                      <span className="text-xs text-slate-400">{day.dateLabel}</span>
                    </div>

                    <div className="divide-y divide-slate-800/70">
                      {day.sessions.map((session) => {
                        const isDone = completedSessionIds.includes(session.id);
                        const typeMeta = sessionTypeStyles[session.type];
                        return (
                          <button
                            key={session.id}
                            type="button"
                            onClick={() => onToggleSession(session.id)}
                            className={`flex w-full items-start gap-3.5 py-3 text-left transition-colors hover:bg-slate-800/30 px-2 -mx-2 rounded-xl ${
                              isDone ? 'opacity-65' : ''
                            }`}
                          >
                            <span className="mt-0.5 text-indigo-400 shrink-0">
                              {isDone ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                              ) : (
                                <Circle className="h-4 w-4 text-slate-500" />
                              )}
                            </span>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={`text-sm font-medium ${
                                    isDone ? 'line-through text-slate-400' : 'text-white'
                                  }`}
                                >
                                  {session.title}
                                </span>
                                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 font-mono tabular-nums shrink-0">
                                  <Clock className="h-3 w-3" />
                                  {session.timeSlot} ({session.durationMinutes}m)
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className={typeMeta.badgeClass}>{typeMeta.label}</span>
                                <span className="text-slate-600" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-slate-400">{session.subject}</span>
                              </div>
                              <p className="text-xs text-slate-400 leading-relaxed">
                                {session.objective}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Exam Readiness Tips */}
              {activePlan.examTips.length > 0 && (
                <div className="glass-surface rounded-2xl p-5 space-y-2.5">
                  <h4 className="font-display text-sm font-semibold text-white">
                    Exam Preparation Tips
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    {activePlan.examTips.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                        <span className="leading-relaxed">{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <div className="glass-panel rounded-2xl p-10 flex min-h-[420px] flex-col items-center justify-center text-center space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/70 text-indigo-400">
                <CalendarDays className="h-6 w-6" />
              </div>
              <h3 className="font-display text-base font-semibold text-white">
                No study schedule generated yet
              </h3>
              <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                Enter your subjects, topics, and exam date on the left to build a day-by-day plan
                complete with breaks and revision blocks.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
