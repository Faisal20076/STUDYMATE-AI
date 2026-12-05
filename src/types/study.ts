export type WorkspaceTab =
  | 'dashboard'
  | 'summarizer'
  | 'quiz'
  | 'explainer'
  | 'planner'
  | 'chat';

export type SummaryMode = 'concise' | 'detailed' | 'bullets';

export interface SummaryResult {
  title: string;
  subject: string;
  mode: SummaryMode;
  summary: string;
  bulletPoints: string[];
  keyConcepts: Array<{
    term: string;
    definition: string;
  }>;
  keywords: string[];
  studyTip: string;
}

export interface ExtractedFileResult {
  fileName: string;
  fileType: 'txt' | 'pdf';
  extractedText: string;
  characterCount: number;
  pageCount?: number;
  extractionMethod: 'text-parser' | 'gemini-ocr';
}

export type QuizQuestionType = 'mcq' | 'true_false' | 'short_answer' | 'mixed';
export type QuizDifficulty = 'beginner' | 'intermediate' | 'advanced';

export interface QuizQuestion {
  id: string;
  type: 'mcq' | 'true_false' | 'short_answer';
  question: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface QuizResult {
  quizTitle: string;
  subject: string;
  difficulty: QuizDifficulty;
  questions: QuizQuestion[];
}

export interface ShortAnswerGradeResult {
  isCorrect: boolean;
  score: number;
  feedback: string;
}

export type ExplanationMode = 'beginner' | 'advanced';

export interface ConceptExplanationResult {
  topic: string;
  subject: string;
  mode: ExplanationMode;
  overview: string;
  stepByStep: Array<{
    stepNumber: number;
    title: string;
    explanation: string;
  }>;
  realLifeExamples: Array<{
    title: string;
    scenario: string;
    connection: string;
  }>;
  commonMisconceptions: Array<{
    myth: string;
    reality: string;
  }>;
  relatedTopics: string[];
}

export type StudyPlanDifficulty = 'light' | 'moderate' | 'intensive';

export interface StudySessionItem {
  id: string;
  timeSlot: string;
  title: string;
  subject: string;
  type: 'study' | 'break' | 'revision' | 'practice';
  durationMinutes: number;
  objective: string;
}

export interface StudyPlanDay {
  dayNumber: number;
  dateLabel: string;
  focusTheme: string;
  sessions: StudySessionItem[];
}

export interface StudyPlanResult {
  planTitle: string;
  summary: string;
  examDate: string;
  daysRemaining: number;
  dailyHours: number;
  difficulty: StudyPlanDifficulty;
  days: StudyPlanDay[];
  examTips: string[];
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  suggestedFollowUps?: string[];
}

export interface StudyActivity {
  id: string;
  type: 'summary' | 'quiz' | 'concept' | 'plan' | 'chat';
  title: string;
  subject: string;
  detail: string;
  timestamp: string;
  targetTab: WorkspaceTab;
}

export interface QuizHistoryRecord {
  id: string;
  title: string;
  subject: string;
  scorePercent: number;
  correctCount: number;
  totalQuestions: number;
  difficulty: QuizDifficulty;
  timestamp: string;
}
