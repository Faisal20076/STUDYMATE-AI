import { useCallback, useEffect, useState } from 'react';
import type {
  ChatTurn,
  ConceptExplanationResult,
  QuizHistoryRecord,
  StudyActivity,
  StudyPlanResult,
  SummaryResult,
} from '../types/study';

export interface NotesDraftState {
  title: string;
  text: string;
  mode: 'concise' | 'detailed' | 'bullets';
  fileMeta: {
    fileName: string;
    fileType: string;
    pageCount?: number;
    extractionMethod: string;
  } | null;
}

interface WorkspacePersistedState {
  activities: StudyActivity[];
  quizHistory: QuizHistoryRecord[];
  latestSummary: SummaryResult | null;
  notesDraft: NotesDraftState;
  latestConcept: ConceptExplanationResult | null;
  activePlan: StudyPlanResult | null;
  completedSessionIds: string[];
  chatMessages: ChatTurn[];
}

const STORAGE_KEY = 'studymate_ai_workspace_v1';

const DEFAULT_NOTES_DRAFT: NotesDraftState = {
  title: '',
  text: '',
  mode: 'concise',
  fileMeta: null,
};

const DEFAULT_STATE: WorkspacePersistedState = {
  activities: [],
  quizHistory: [],
  latestSummary: null,
  notesDraft: DEFAULT_NOTES_DRAFT,
  latestConcept: null,
  activePlan: null,
  completedSessionIds: [],
  chatMessages: [],
};

const MAX_PERSISTED_NOTES_CHARS = 250_000;

function isValidSummary(value: unknown): value is SummaryResult {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<SummaryResult>;
  return typeof s.title === 'string' && typeof s.summary === 'string';
}

function loadInitialState(): WorkspacePersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<WorkspacePersistedState>;
    return {
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
      quizHistory: Array.isArray(parsed.quizHistory) ? parsed.quizHistory : [],
      latestSummary: isValidSummary(parsed.latestSummary) ? parsed.latestSummary : null,
      notesDraft:
        parsed.notesDraft && typeof parsed.notesDraft.text === 'string'
          ? {
              title: typeof parsed.notesDraft.title === 'string' ? parsed.notesDraft.title : '',
              text: parsed.notesDraft.text,
              mode:
                parsed.notesDraft.mode === 'detailed' || parsed.notesDraft.mode === 'bullets'
                  ? parsed.notesDraft.mode
                  : 'concise',
              fileMeta: parsed.notesDraft.fileMeta ?? null,
            }
          : DEFAULT_NOTES_DRAFT,
      latestConcept: parsed.latestConcept ?? null,
      activePlan: parsed.activePlan ?? null,
      completedSessionIds: Array.isArray(parsed.completedSessionIds)
        ? parsed.completedSessionIds
        : [],
      chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function useStudyWorkspace() {
  const [state, setState] = useState<WorkspacePersistedState>(loadInitialState);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const persistableState: WorkspacePersistedState =
          state.notesDraft.text.length > MAX_PERSISTED_NOTES_CHARS
            ? {
                ...state,
                notesDraft: {
                  ...state.notesDraft,
                  text: state.notesDraft.text.slice(0, MAX_PERSISTED_NOTES_CHARS),
                },
              }
            : state;
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persistableState));
      } catch {
        // Ignore storage quota errors cleanly
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [state]);

  const recordActivity = useCallback(
    (activity: Omit<StudyActivity, 'id' | 'timestamp'>) => {
      const entry: StudyActivity = {
        ...activity,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        activities: [entry, ...prev.activities].slice(0, 25),
      }));
    },
    []
  );

  const saveSummary = useCallback((summary: SummaryResult) => {
    const entry: StudyActivity = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: 'summary',
      title: summary.title,
      subject: summary.subject,
      detail: `${summary.mode === 'bullets' ? 'Bullet Notes' : summary.mode === 'detailed' ? 'Detailed Summary' : 'Concise Summary'} · ${summary.keyConcepts.length} key concepts`,
      timestamp: new Date().toISOString(),
      targetTab: 'summarizer',
    };
    setState((prev) => ({
      ...prev,
      latestSummary: summary,
      activities: [entry, ...prev.activities].slice(0, 25),
    }));
  }, []);

  const saveQuizResult = useCallback((record: Omit<QuizHistoryRecord, 'id' | 'timestamp'>) => {
    const now = new Date().toISOString();
    const quizRecord: QuizHistoryRecord = {
      ...record,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: now,
    };
    const activityEntry: StudyActivity = {
      id: `${Date.now()}-act-${Math.random().toString(36).slice(2, 6)}`,
      type: 'quiz',
      title: record.title,
      subject: record.subject,
      detail: `Score ${record.scorePercent}% (${record.correctCount}/${record.totalQuestions}) · ${record.difficulty}`,
      timestamp: now,
      targetTab: 'quiz',
    };
    setState((prev) => ({
      ...prev,
      quizHistory: [quizRecord, ...prev.quizHistory].slice(0, 20),
      activities: [activityEntry, ...prev.activities].slice(0, 25),
    }));
  }, []);

  const saveConcept = useCallback((concept: ConceptExplanationResult) => {
    const activityEntry: StudyActivity = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: 'concept',
      title: concept.topic,
      subject: concept.subject,
      detail: `${concept.mode === 'beginner' ? 'Beginner-friendly' : 'Advanced'} explanation · ${concept.stepByStep.length} steps`,
      timestamp: new Date().toISOString(),
      targetTab: 'explainer',
    };
    setState((prev) => ({
      ...prev,
      latestConcept: concept,
      activities: [activityEntry, ...prev.activities].slice(0, 25),
    }));
  }, []);

  const saveStudyPlan = useCallback((plan: StudyPlanResult) => {
    const activityEntry: StudyActivity = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      type: 'plan',
      title: plan.planTitle,
      subject: `${plan.days.length}-Day Schedule`,
      detail: `${plan.dailyHours} hrs/day · Exam ${plan.examDate}`,
      timestamp: new Date().toISOString(),
      targetTab: 'planner',
    };
    setState((prev) => ({
      ...prev,
      activePlan: plan,
      completedSessionIds: [],
      activities: [activityEntry, ...prev.activities].slice(0, 25),
    }));
  }, []);

  const togglePlanSession = useCallback((sessionId: string) => {
    setState((prev) => {
      const exists = prev.completedSessionIds.includes(sessionId);
      return {
        ...prev,
        completedSessionIds: exists
          ? prev.completedSessionIds.filter((id) => id !== sessionId)
          : [...prev.completedSessionIds, sessionId],
      };
    });
  }, []);

  const setChatMessages = useCallback((updater: ChatTurn[] | ((prev: ChatTurn[]) => ChatTurn[])) => {
    setState((prev) => ({
      ...prev,
      chatMessages: typeof updater === 'function' ? updater(prev.chatMessages) : updater,
    }));
  }, []);

  const updateNotesDraft = useCallback(
    (updater: Partial<NotesDraftState> | ((prev: NotesDraftState) => NotesDraftState)) => {
      setState((prev) => ({
        ...prev,
        notesDraft:
          typeof updater === 'function'
            ? updater(prev.notesDraft)
            : { ...prev.notesDraft, ...updater },
      }));
    },
    []
  );

  const clearChat = useCallback(() => {
    setState((prev) => ({
      ...prev,
      chatMessages: [],
    }));
  }, []);

  // Derived study metrics
  const summariesCount = state.activities.filter((a) => a.type === 'summary').length;
  const conceptsCount = state.activities.filter((a) => a.type === 'concept').length;
  const quizzesCount = state.quizHistory.length;
  const averageQuizScore =
    quizzesCount > 0
      ? Math.round(
          state.quizHistory.reduce((acc, q) => acc + q.scorePercent, 0) / quizzesCount
        )
      : null;

  const totalPlanSessions = state.activePlan
    ? state.activePlan.days.reduce((acc, d) => acc + d.sessions.length, 0)
    : 0;
  const completedPlanSessions = state.completedSessionIds.length;
  const planProgressPercent =
    totalPlanSessions > 0 ? Math.round((completedPlanSessions / totalPlanSessions) * 100) : 0;

  return {
    ...state,
    metrics: {
      summariesCount,
      conceptsCount,
      quizzesCount,
      averageQuizScore,
      totalPlanSessions,
      completedPlanSessions,
      planProgressPercent,
    },
    recordActivity,
    saveSummary,
    updateNotesDraft,
    saveQuizResult,
    saveConcept,
    saveStudyPlan,
    togglePlanSession,
    setChatMessages,
    clearChat,
  };
}
