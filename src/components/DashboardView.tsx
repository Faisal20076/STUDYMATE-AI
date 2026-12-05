import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  FileText,
  Lightbulb,
  MessageSquare,
} from 'lucide-react';
import type {
  QuizHistoryRecord,
  StudyActivity,
  StudyPlanResult,
  WorkspaceTab,
} from '../types/study';

interface DashboardViewProps {
  onNavigate: (tab: WorkspaceTab) => void;
  onQuickExplainTopic: (topic: string) => void;
  activities: StudyActivity[];
  quizHistory: QuizHistoryRecord[];
  activePlan: StudyPlanResult | null;
  metrics: {
    summariesCount: number;
    conceptsCount: number;
    quizzesCount: number;
    averageQuizScore: number | null;
    totalPlanSessions: number;
    completedPlanSessions: number;
    planProgressPercent: number;
  };
}

function formatRelativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onQuickExplainTopic,
  activities,
  quizHistory,
  activePlan,
  metrics,
}) => {
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const tools = [
    {
      id: 'summarizer' as WorkspaceTab,
      title: 'Notes Summarizer',
      description: 'Upload TXT/PDF or paste lecture notes for structured summaries and key terms.',
      actionLabel: 'Summarize Notes',
      icon: FileText,
      accent: 'from-indigo-500/20 to-blue-500/10 text-indigo-300 border-indigo-500/25',
    },
    {
      id: 'quiz' as WorkspaceTab,
      title: 'Quiz Generator',
      description: 'Build interactive MCQ, True/False, and short-answer practice tests.',
      actionLabel: 'Create Quiz',
      icon: CheckSquare,
      accent: 'from-blue-500/20 to-cyan-500/10 text-blue-300 border-blue-500/25',
    },
    {
      id: 'explainer' as WorkspaceTab,
      title: 'Concept Explainer',
      description: 'Break down tough academic topics step-by-step with real-life examples.',
      actionLabel: 'Explore Topic',
      icon: Lightbulb,
      accent: 'from-violet-500/20 to-indigo-500/10 text-violet-300 border-violet-500/25',
    },
    {
      id: 'planner' as WorkspaceTab,
      title: 'Study Plan Generator',
      description: 'Create a daily exam schedule balancing deep study, breaks, and revision.',
      actionLabel: 'Build Schedule',
      icon: CalendarDays,
      accent: 'from-indigo-500/20 to-violet-500/10 text-indigo-300 border-indigo-500/25',
    },
    {
      id: 'chat' as WorkspaceTab,
      title: 'AI Study Chat',
      description: 'Ask follow-up questions and work through problems in a guided chat.',
      actionLabel: 'Open Tutor Chat',
      icon: MessageSquare,
      accent: 'from-blue-500/20 to-indigo-500/10 text-blue-300 border-blue-500/25',
    },
  ];

  const activityIcons: Record<StudyActivity['type'], React.ComponentType<{ className?: string }>> = {
    summary: FileText,
    quiz: CheckSquare,
    concept: Lightbulb,
    plan: CalendarDays,
    chat: MessageSquare,
  };

  return (
    <div className="space-y-8">
      {/* Welcome Hero Banner */}
      <section className="glass-panel rounded-2xl p-6 sm:p-8 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-gradient-to-br from-indigo-500/20 via-blue-500/10 to-transparent blur-2xl"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5 max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-indigo-300">
              STUDYMATE AI Workspace
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
              {greeting}. Ready for focused study?
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Your Personal AI-Powered Learning Companion. Turn raw lecture notes into concise
              study guides, test your recall, and organize your exam preparation in one place.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('summarizer')}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-all duration-150 hover:from-indigo-500 hover:to-blue-500 whitespace-nowrap"
            >
              <FileText className="h-4 w-4" />
              <span>Summarize Notes</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('quiz')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/70 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap"
            >
              <CheckSquare className="h-4 w-4 text-indigo-400" />
              <span>Start Practice Quiz</span>
            </button>
          </div>
        </div>
      </section>

      {/* Study Progress & Activity Overview KPI Strip */}
      <section aria-label="Learning activity overview">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="glass-surface rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Notes Summarized</span>
              <FileText className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="font-display text-2xl font-bold text-white tabular-nums">
              {metrics.summariesCount}
            </div>
            <p className="text-xs text-slate-400">
              {metrics.summariesCount === 0
                ? 'Upload a PDF or paste notes to begin'
                : 'Summaries saved in this workspace'}
            </p>
          </div>

          <div className="glass-surface rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Quizzes Completed</span>
              <CheckSquare className="h-4 w-4 text-blue-400" />
            </div>
            <div className="font-display text-2xl font-bold text-white tabular-nums">
              {metrics.quizzesCount}
            </div>
            <p className="text-xs text-slate-400 tabular-nums">
              {metrics.averageQuizScore !== null
                ? `Average score: ${metrics.averageQuizScore}%`
                : 'No graded quizzes recorded yet'}
            </p>
          </div>

          <div className="glass-surface rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Concepts Explored</span>
              <Lightbulb className="h-4 w-4 text-violet-400" />
            </div>
            <div className="font-display text-2xl font-bold text-white tabular-nums">
              {metrics.conceptsCount}
            </div>
            <p className="text-xs text-slate-400">
              {metrics.conceptsCount === 0
                ? 'Break down any topic step by step'
                : 'Topics studied with examples'}
            </p>
          </div>

          <div className="glass-surface rounded-2xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Study Plan Progress</span>
              <CalendarDays className="h-4 w-4 text-indigo-400" />
            </div>
            <div className="font-display text-2xl font-bold text-white tabular-nums">
              {activePlan ? `${metrics.planProgressPercent}%` : '—'}
            </div>
            {activePlan ? (
              <div className="space-y-1.5">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-blue-500 transition-all duration-300"
                    style={{ width: `${metrics.planProgressPercent}%` }}
                  />
                </div>
                <p className="text-xs text-slate-400 tabular-nums">
                  {metrics.completedPlanSessions} of {metrics.totalPlanSessions} sessions done
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">No active exam schedule yet</p>
            )}
          </div>
        </div>
      </section>

      {/* Quick Access to All AI Tools */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-semibold text-white">AI Study Suite</h3>
            <p className="text-xs sm:text-sm text-slate-400">
              Select a tool below to start working with your course material.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onNavigate(tool.id)}
                className="group glass-panel rounded-2xl p-5 text-left transition-all duration-150 hover:border-indigo-500/40 hover:bg-slate-900/90 flex flex-col justify-between gap-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <div className="space-y-3">
                  <div
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br border ${tool.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="font-display text-base font-semibold text-white group-hover:text-indigo-200 transition-colors">
                      {tool.title}
                    </h4>
                    <p className="text-sm text-slate-400 leading-relaxed">{tool.description}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-300 group-hover:text-indigo-200">
                  <span>{tool.actionLabel}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Activity & Progress Split */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recently Studied Topics */}
        <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">
                Recently Studied Topics
              </h3>
              <p className="text-xs text-slate-400">
                Your real activity across summaries, quizzes, and concepts.
              </p>
            </div>
            <Clock className="h-4 w-4 text-slate-500 shrink-0" />
          </div>

          {activities.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center space-y-4">
              <BookOpen className="mx-auto h-7 w-7 text-slate-500" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-200">No study sessions logged yet</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Start by summarizing your notes or asking the Concept Explainer to break down a
                  topic below.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {[
                  'Cellular Respiration',
                  'Bayes Theorem',
                  'Supply and Demand Elasticity',
                ].map((sampleTopic) => (
                  <button
                    key={sampleTopic}
                    type="button"
                    onClick={() => onQuickExplainTopic(sampleTopic)}
                    className="rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-indigo-500/40 hover:text-white"
                  >
                    Explain {sampleTopic}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {activities.slice(0, 6).map((activity) => {
                const Icon = activityIcons[activity.type];
                return (
                  <button
                    key={activity.id}
                    type="button"
                    onClick={() => onNavigate(activity.targetTab)}
                    className="flex w-full items-center justify-between gap-4 py-3.5 text-left transition-colors hover:bg-slate-800/30 px-2 -mx-2 rounded-lg"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800/80 text-indigo-300 border border-slate-700/60">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-medium text-white truncate">
                          {activity.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                          <span>{activity.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span>{activity.detail}</span>
                        </div>
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                      {formatRelativeTime(activity.timestamp)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Quiz & Schedule Progress Card */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">
                Performance & Exam Readiness
              </h3>
              <p className="text-xs text-slate-400">Recent quiz scores and schedule status.</p>
            </div>
            <CheckCircle2 className="h-4 w-4 text-slate-500 shrink-0" />
          </div>

          {quizHistory.length > 0 ? (
            <div className="space-y-3">
              {quizHistory.slice(0, 4).map((quiz) => (
                <div
                  key={quiz.id}
                  className="flex items-center justify-between gap-3 border-b border-slate-800/70 pb-3 last:border-b-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-200 truncate">{quiz.title}</div>
                    <div className="text-xs text-slate-400">
                      {quiz.subject} · {quiz.correctCount}/{quiz.totalQuestions} correct
                    </div>
                  </div>
                  <div className="font-mono text-sm font-semibold text-indigo-300 tabular-nums shrink-0">
                    {quiz.scorePercent}%
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-5 space-y-3">
              <p className="text-sm text-slate-300">
                Complete a practice quiz to track your comprehension across subjects.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('quiz')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200"
              >
                <span>Launch Quiz Generator</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {activePlan && (
            <div className="border-t border-slate-800/80 pt-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300 truncate">{activePlan.planTitle}</span>
                <span className="font-mono text-indigo-300 tabular-nums shrink-0">
                  {metrics.planProgressPercent}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-blue-500 transition-all duration-300"
                  style={{ width: `${metrics.planProgressPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Exam: {activePlan.examDate}</span>
                <button
                  type="button"
                  onClick={() => onNavigate('planner')}
                  className="text-indigo-300 hover:text-indigo-200 font-medium"
                >
                  Open Schedule
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
