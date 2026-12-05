import React, { useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckSquare,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  Menu,
  MessageSquare,
  X,
} from 'lucide-react';
import type { WorkspaceTab } from '../types/study';

interface LayoutProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  studySessionCount: number;
  planProgressPercent: number;
  hasActivePlan: boolean;
  children: React.ReactNode;
}

interface NavItem {
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'summarizer', label: 'Notes Summarizer', icon: FileText },
  { id: 'quiz', label: 'Quiz Generator', icon: CheckSquare },
  { id: 'explainer', label: 'Concept Explainer', icon: Lightbulb },
  { id: 'planner', label: 'Study Planner', icon: CalendarDays },
  { id: 'chat', label: 'AI Study Chat', icon: MessageSquare },
];

const TAB_TITLES: Record<WorkspaceTab, string> = {
  dashboard: 'Dashboard',
  summarizer: 'Notes Summarizer',
  quiz: 'Quiz Generator',
  explainer: 'Concept Explainer',
  planner: 'Study Plan Generator',
  chat: 'AI Study Chat',
};

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  studySessionCount,
  planProgressPercent,
  hasActivePlan,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (tab: WorkspaceTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#090F20]/95 backdrop-blur-xl border-r border-slate-800/80 px-4 py-5">
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-slate-800/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-blue-500 to-violet-600 text-white shadow-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
              STUDYMATE AI
            </div>
            <div className="truncate text-xs text-slate-400">Learning Companion</div>
          </div>
        </button>

        <nav aria-label="Workspace navigation" className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  isActive
                    ? 'bg-gradient-to-r from-indigo-500/20 via-blue-500/15 to-transparent text-white border border-indigo-500/30'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    isActive ? 'text-indigo-400' : 'text-slate-400 group-hover:text-slate-200'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300">Workspace Activity</span>
          <span className="font-mono text-indigo-300 tabular-nums">{studySessionCount} logged</span>
        </div>
        {hasActivePlan ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Active Study Plan</span>
              <span className="font-mono text-slate-200 tabular-nums">{planProgressPercent}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-blue-500 transition-all duration-300"
                style={{ width: `${planProgressPercent}%` }}
              />
            </div>
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-slate-400">
            Create a study plan or summarize notes to track your progress.
          </p>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-[#070B16] text-slate-100 flex">
      {/* Subtle ambient background gradients */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/4 h-[420px] w-[520px] rounded-full bg-indigo-600/10 blur-[120px]" />
        <div className="absolute top-1/3 -right-32 h-[380px] w-[420px] rounded-full bg-blue-600/10 blur-[120px]" />
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen z-20">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 z-20 rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Top Bar (3-zone contract: Breadcrumb — Spacer — 1 Primary Action) */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-800/80 bg-[#070B16]/85 px-4 sm:px-6 lg:px-8 backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800 hover:text-white lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap">
                STUDYMATE AI
              </span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">
                /
              </span>
              <h1 className="font-display text-base sm:text-lg font-semibold text-white truncate">
                {TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeTab !== 'chat' ? (
              <button
                type="button"
                onClick={() => onSelectTab('chat')}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2 text-xs sm:text-sm font-medium text-white shadow-sm transition-all duration-150 hover:from-indigo-500 hover:to-blue-500 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <MessageSquare className="h-4 w-4" />
                <span>Ask AI Tutor</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectTab('summarizer')}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2 text-xs sm:text-sm font-medium text-white shadow-sm transition-all duration-150 hover:from-indigo-500 hover:to-blue-500 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <BookOpen className="h-4 w-4" />
                <span>Summarize Notes</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
