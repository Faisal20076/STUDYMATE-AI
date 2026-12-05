import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  Loader2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { requestQuiz, requestShortAnswerGrade } from '../services/api';
import type {
  QuizDifficulty,
  QuizHistoryRecord,
  QuizQuestionType,
  QuizResult,
  ShortAnswerGradeResult,
} from '../types/study';

interface QuizGeneratorViewProps {
  initialTopicOrNotes?: string;
  onClearInitialTopic?: () => void;
  onSaveQuizResult: (record: Omit<QuizHistoryRecord, 'id' | 'timestamp'>) => void;
}

export const QuizGeneratorView: React.FC<QuizGeneratorViewProps> = ({
  initialTopicOrNotes = '',
  onClearInitialTopic,
  onSaveQuizResult,
}) => {
  const [topicOrNotes, setTopicOrNotes] = useState(initialTopicOrNotes);
  const [questionType, setQuestionType] = useState<QuizQuestionType>('mcq');
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('intermediate');
  const [count, setCount] = useState<number>(5);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isGrading, setIsGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [quiz, setQuiz] = useState<QuizResult | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [shortGrades, setShortGrades] = useState<Record<string, ShortAnswerGradeResult>>({});

  useEffect(() => {
    if (initialTopicOrNotes) {
      setTopicOrNotes(initialTopicOrNotes);
      onClearInitialTopic?.();
    }
  }, [initialTopicOrNotes, onClearInitialTopic]);

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    if (topicOrNotes.trim().length < 3) {
      setError('Please enter a topic or paste study notes to generate a quiz.');
      return;
    }

    setIsGenerating(true);
    try {
      const result = await requestQuiz({
        topicOrNotes: topicOrNotes.trim(),
        questionType,
        difficulty,
        count,
      });
      setQuiz(result);
      setCurrentIndex(0);
      setAnswers({});
      setShortGrades({});
      setSubmitted(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate quiz.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSelectAnswer = (questionId: string, value: string) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  };

  const handleSubmitQuiz = async () => {
    if (!quiz) return;
    setError(null);
    setIsGrading(true);

    try {
      const gradesMap: Record<string, ShortAnswerGradeResult> = {};
      const shortQuestions = quiz.questions.filter((q) => q.type === 'short_answer');

      // Evaluate short-answer responses with Gemini on the server
      for (const sq of shortQuestions) {
        const userAns = answers[sq.id] ?? '';
        const grade = await requestShortAnswerGrade({
          question: sq.question,
          correctAnswer: sq.correctAnswer,
          userAnswer: userAns,
        });
        gradesMap[sq.id] = grade;
      }

      setShortGrades(gradesMap);
      setSubmitted(true);

      // Compute final score
      let earnedPoints = 0;
      for (const q of quiz.questions) {
        if (q.type === 'short_answer') {
          earnedPoints += gradesMap[q.id]?.score ?? 0;
        } else {
          const userVal = (answers[q.id] ?? '').trim().toLowerCase();
          const correctVal = q.correctAnswer.trim().toLowerCase();
          if (userVal === correctVal) {
            earnedPoints += 1;
          }
        }
      }

      const total = quiz.questions.length;
      const scorePercent = total > 0 ? Math.round((earnedPoints / total) * 100) : 0;

      onSaveQuizResult({
        title: quiz.quizTitle,
        subject: quiz.subject,
        scorePercent,
        correctCount: Math.round(earnedPoints * 10) / 10,
        totalQuestions: total,
        difficulty: quiz.difficulty,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to grade quiz answers.');
    } finally {
      setIsGrading(false);
    }
  };

  const handleRetake = () => {
    setAnswers({});
    setShortGrades({});
    setSubmitted(false);
    setCurrentIndex(0);
  };

  const answeredCount = quiz
    ? quiz.questions.filter((q) => (answers[q.id] ?? '').trim().length > 0).length
    : 0;

  const computeResultsSummary = () => {
    if (!quiz) return { earned: 0, total: 0, percent: 0 };
    let earned = 0;
    for (const q of quiz.questions) {
      if (q.type === 'short_answer') {
        earned += shortGrades[q.id]?.score ?? 0;
      } else {
        const userVal = (answers[q.id] ?? '').trim().toLowerCase();
        if (userVal === q.correctAnswer.trim().toLowerCase()) {
          earned += 1;
        }
      }
    }
    const total = quiz.questions.length;
    return {
      earned: Math.round(earned * 10) / 10,
      total,
      percent: total > 0 ? Math.round((earned / total) * 100) : 0,
    };
  };

  const activeQuestion = quiz?.questions[currentIndex];
  const scoreSummary = computeResultsSummary();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-bold text-white">Quiz Generator</h2>
        <p className="text-sm text-slate-400">
          Generate custom multiple-choice, true/false, or short-answer assessments with instant
          explanations and score tracking.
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
        {/* Quiz Configuration Form */}
        <form
          onSubmit={handleGenerate}
          className="xl:col-span-4 glass-panel rounded-2xl p-5 sm:p-6 space-y-5 h-fit"
        >
          <div className="space-y-2">
            <label htmlFor="quiz-topic" className="block text-xs font-medium text-slate-300">
              Topic or Study Material
            </label>
            <textarea
              id="quiz-topic"
              rows={5}
              value={topicOrNotes}
              onChange={(e) => setTopicOrNotes(e.target.value)}
              placeholder="e.g., Photosynthesis light-dependent reactions and the Calvin cycle, or paste lecture notes..."
              className="w-full resize-y rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-300">Question Format</span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900/80 p-1 border border-slate-800">
              {(
                [
                  { id: 'mcq', label: 'Multiple Choice' },
                  { id: 'true_false', label: 'True / False' },
                  { id: 'short_answer', label: 'Short Answer' },
                  { id: 'mixed', label: 'Mixed' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setQuestionType(item.id)}
                  className={`rounded-lg px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    questionType === item.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-300">Difficulty</span>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-900/80 p-1 border border-slate-800">
              {(['beginner', 'intermediate', 'advanced'] as const).map((level) => (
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

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">Number of Questions</span>
              <span className="font-mono text-indigo-300 tabular-nums">{count} questions</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-slate-900/80 p-1 border border-slate-800">
              {[3, 5, 8, 10].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setCount(num)}
                  className={`rounded-lg py-2 font-mono text-xs font-medium tabular-nums transition-colors ${
                    count === num
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {num}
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
                <span>Generating Quiz...</span>
              </>
            ) : (
              <>
                <CheckSquare className="h-4 w-4" />
                <span>Generate Quiz</span>
              </>
            )}
          </button>
        </form>

        {/* Interactive Quiz Workspace */}
        <div className="xl:col-span-8 glass-panel rounded-2xl p-5 sm:p-6">
          {isGenerating ? (
            <div className="flex min-h-[400px] flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
              <p className="text-sm font-medium text-slate-200">
                Crafting {count} {difficulty} questions...
              </p>
              <p className="text-xs text-slate-400">
                Building distractors and answer explanations.
              </p>
            </div>
          ) : quiz && !submitted && activeQuestion ? (
            <div className="space-y-6">
              {/* Quiz Progress Header */}
              <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="text-xs text-indigo-300 capitalize">
                    {quiz.subject} · {quiz.difficulty}
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">{quiz.quizTitle}</h3>
                </div>
                <div className="text-xs text-slate-300 font-mono tabular-nums shrink-0">
                  Question {currentIndex + 1} of {quiz.questions.length} · {answeredCount}/
                  {quiz.questions.length} answered
                </div>
              </div>

              {/* Question Stepper Pills */}
              <div className="flex flex-wrap gap-1.5">
                {quiz.questions.map((q, idx) => {
                  const isAnswered = (answers[q.id] ?? '').trim().length > 0;
                  const isCurrent = idx === currentIndex;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      className={`h-8 w-8 rounded-lg font-mono text-xs font-semibold tabular-nums transition-colors border ${
                        isCurrent
                          ? 'bg-indigo-600 text-white border-indigo-400'
                          : isAnswered
                            ? 'bg-indigo-500/20 text-indigo-200 border-indigo-500/30'
                            : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              {/* Active Question Card */}
              <div className="space-y-5 pt-2">
                <div className="space-y-2">
                  <span className="text-xs font-medium text-slate-400">
                    {activeQuestion.type === 'mcq'
                      ? 'Multiple Choice'
                      : activeQuestion.type === 'true_false'
                        ? 'True or False'
                        : 'Short Answer'}
                  </span>
                  <h4 className="text-base sm:text-lg font-medium leading-relaxed text-white">
                    {activeQuestion.question}
                  </h4>
                </div>

                {activeQuestion.type === 'short_answer' ? (
                  <div className="space-y-2">
                    <label
                      htmlFor={`short-${activeQuestion.id}`}
                      className="text-xs font-medium text-slate-400"
                    >
                      Your Answer
                    </label>
                    <textarea
                      id={`short-${activeQuestion.id}`}
                      rows={4}
                      value={answers[activeQuestion.id] ?? ''}
                      onChange={(e) => handleSelectAnswer(activeQuestion.id, e.target.value)}
                      placeholder="Write a concise answer in your own words..."
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activeQuestion.options.map((opt, oIdx) => {
                      const isSelected = answers[activeQuestion.id] === opt;
                      const letter = String.fromCharCode(65 + oIdx);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleSelectAnswer(activeQuestion.id, opt)}
                          className={`flex w-full items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left text-sm transition-all duration-150 ${
                            isSelected
                              ? 'border-indigo-500 bg-indigo-500/15 text-white'
                              : 'border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-800/60'
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold ${
                              isSelected
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {activeQuestion.type === 'true_false' ? opt[0] : letter}
                          </span>
                          <span className="leading-relaxed">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Navigation & Submit Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    className="rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  {currentIndex < quiz.questions.length - 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentIndex((i) => Math.min(quiz.questions.length - 1, i + 1))
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isGrading}
                  onClick={() => void handleSubmitQuiz()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50"
                >
                  {isGrading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Grading Answers...</span>
                    </>
                  ) : (
                    <span>Submit Quiz</span>
                  )}
                </button>
              </div>
            </div>
          ) : quiz && submitted ? (
            <div className="space-y-6">
              {/* Score Summary Banner */}
              <div className="flex flex-col gap-4 rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-950/60 via-slate-900/80 to-blue-950/50 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="text-xs font-medium text-indigo-300">
                    Quiz Complete · {quiz.subject}
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">{quiz.quizTitle}</h3>
                  <p className="text-sm text-slate-300 tabular-nums">
                    Final Score: {scoreSummary.earned} out of {scoreSummary.total} (
                    {scoreSummary.percent}%)
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="font-display text-3xl font-bold text-indigo-300 tabular-nums">
                    {scoreSummary.percent}%
                  </div>
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Retake</span>
                  </button>
                </div>
              </div>

              {/* Per-Question Answer Review */}
              <div className="space-y-4">
                {quiz.questions.map((q, idx) => {
                  const userAnswer = (answers[q.id] ?? '').trim();
                  const shortGrade = shortGrades[q.id];
                  const isCorrect =
                    q.type === 'short_answer'
                      ? Boolean(shortGrade?.isCorrect)
                      : userAnswer.toLowerCase() === q.correctAnswer.trim().toLowerCase();

                  return (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span className="text-xs font-mono text-slate-400 tabular-nums">
                            Question {idx + 1}
                          </span>
                          <h4 className="text-sm sm:text-base font-medium text-white">
                            {q.question}
                          </h4>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                            isCorrect
                              ? 'text-emerald-400'
                              : q.type === 'short_answer' && shortGrade?.score === 0.5
                                ? 'text-amber-400'
                                : 'text-rose-400'
                          }`}
                        >
                          {isCorrect ? (
                            <>
                              <CheckCircle2 className="h-4 w-4" />
                              <span>Correct</span>
                            </>
                          ) : q.type === 'short_answer' && shortGrade?.score === 0.5 ? (
                            <>
                              <CheckCircle2 className="h-4 w-4" />
                              <span>Partial (0.5)</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-4 w-4" />
                              <span>Incorrect</span>
                            </>
                          )}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                        <div className="rounded-lg bg-slate-950/60 p-3 border border-slate-800/80">
                          <div className="text-slate-400 mb-1">Your Answer</div>
                          <div className="text-slate-200 font-medium">
                            {userAnswer || 'No answer submitted'}
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-950/60 p-3 border border-slate-800/80">
                          <div className="text-slate-400 mb-1">Correct Answer</div>
                          <div className="text-emerald-300 font-medium">{q.correctAnswer}</div>
                        </div>
                      </div>

                      {shortGrade?.feedback && (
                        <p className="text-xs text-indigo-200">
                          <span className="font-semibold">Grader Feedback:</span>{' '}
                          {shortGrade.feedback}
                        </p>
                      )}

                      <p className="text-xs leading-relaxed text-slate-300">
                        <span className="font-semibold text-slate-200">Explanation:</span>{' '}
                        {q.explanation}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex min-h-[400px] flex-col items-center justify-center text-center px-4 space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/70 text-blue-400">
                <CheckSquare className="h-6 w-6" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="font-display text-base font-semibold text-white">
                  Ready to test your knowledge
                </h3>
                <p className="text-xs leading-relaxed text-slate-400">
                  Enter any topic or paste your study notes on the left, choose difficulty and
                  question count, and take an interactive AI-graded quiz.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
