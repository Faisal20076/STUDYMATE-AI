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
  score: number; // 0 to 1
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
  role: 'user' | 'model';
  text: string;
}

export interface ChatReplyResult {
  reply: string;
  suggestedFollowUps: string[];
}
