import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckSquare,
  Compass,
  Lightbulb,
  Loader2,
  Search,
} from 'lucide-react';
import { requestConceptExplanation } from '../services/api';
import type { ConceptExplanationResult, ExplanationMode } from '../types/study';
import { FormattedText } from './FormattedText';

interface ConceptExplainerViewProps {
  initialTopic?: string;
  onClearInitialTopic?: () => void;
  latestConcept: ConceptExplanationResult | null;
  onSaveConcept: (concept: ConceptExplanationResult) => void;
  onQuizTopic: (topic: string) => void;
}

const SAMPLE_TOPICS = [
  'Cellular Respiration',
  'Quantum Entanglement',
  'Fourier Transform',
  'Opportunity Cost',
  'CRISPR-Cas9',
  'TCP vs UDP',
];

export const ConceptExplainerView: React.FC<ConceptExplainerViewProps> = ({
  initialTopic = '',
  onClearInitialTopic,
  latestConcept,
  onSaveConcept,
  onQuizTopic,
}) => {
  const [topic, setTopic] = useState(initialTopic);
  const [context, setContext] = useState('');
  const [mode, setMode] = useState<ExplanationMode>('beginner');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runExplanation = async (targetTopic: string, targetMode: ExplanationMode) => {
    setError(null);
    if (targetTopic.trim().length < 2) {
      setError('Please enter an academic concept or topic to explain.');
      return;
    }

    setTopic(targetTopic);
    setMode(targetMode);
    setIsLoading(true);
    try {
      const result = await requestConceptExplanation({
        topic: targetTopic.trim(),
        mode: targetMode,
        context: context.trim() || undefined,
      });
      onSaveConcept(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to explain concept.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialTopic) {
      setTopic(initialTopic);
      onClearInitialTopic?.();
      void runExplanation(initialTopic, mode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTopic]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runExplanation(topic, mode);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-bold text-white">Concept Explainer</h2>
        <p className="text-sm text-slate-400">
          Understand any academic topic clearly with step-by-step breakdowns, real-life examples,
          and beginner or advanced depth.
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

      {/* Search & Mode Controls */}
      <form onSubmit={handleSubmit} className="glass-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-2">
            <label htmlFor="concept-topic" className="block text-xs font-medium text-slate-300">
              Academic Topic or Concept
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="concept-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Mitosis, Black-Scholes Model, Deadlock in OS..."
                className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 pl-10 pr-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="lg:col-span-3 space-y-2">
            <label htmlFor="concept-context" className="block text-xs font-medium text-slate-300">
              Course Level / Focus (Optional)
            </label>
            <input
              id="concept-context"
              type="text"
              value={context}
              onChange={(e) => setContext(e.target.value)}
              placeholder="e.g., AP Biology, Linear Algebra"
              className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="lg:col-span-3 space-y-2">
            <span className="block text-xs font-medium text-slate-300">Explanation Mode</span>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-900/80 p-1 border border-slate-800">
              {(
                [
                  { id: 'beginner', label: 'Beginner' },
                  { id: 'advanced', label: 'Advanced' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    mode === m.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">Try:</span>
            {SAMPLE_TOPICS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => void runExplanation(sample, mode)}
                className="rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-1 text-xs text-slate-300 transition-colors hover:border-indigo-500/40 hover:text-white"
              >
                {sample}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Explaining...</span>
              </>
            ) : (
              <>
                <Lightbulb className="h-4 w-4" />
                <span>Explain Concept</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Explanation Output */}
      {isLoading ? (
        <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-5 animate-pulse">
          <div className="h-7 w-1/2 rounded-lg bg-slate-800" />
          <div className="space-y-2.5">
            <div className="h-4 w-full rounded bg-slate-800/80" />
            <div className="h-4 w-5/6 rounded bg-slate-800/80" />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 pt-3">
            <div className="h-32 rounded-xl bg-slate-800/60" />
            <div className="h-32 rounded-xl bg-slate-800/60" />
          </div>
        </div>
      ) : latestConcept ? (
        <div className="space-y-6">
          {/* Overview Card */}
          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="text-xs text-indigo-300">
                  {latestConcept.subject} ·{' '}
                  {latestConcept.mode === 'beginner'
                    ? 'Beginner-Friendly Mode'
                    : 'Advanced Academic Mode'}
                </div>
                <h3 className="font-display text-2xl font-bold text-white">
                  {latestConcept.topic}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    void runExplanation(
                      latestConcept.topic,
                      latestConcept.mode === 'beginner' ? 'advanced' : 'beginner'
                    )
                  }
                  className="rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  Switch to {latestConcept.mode === 'beginner' ? 'Advanced' : 'Beginner'} Mode
                </button>
                <button
                  type="button"
                  onClick={() => onQuizTopic(latestConcept.topic)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>Quiz Me</span>
                </button>
              </div>
            </div>

            <FormattedText text={latestConcept.overview} />
          </div>

          {/* Step-by-Step Breakdown */}
          <div className="glass-panel rounded-2xl p-6 space-y-5">
            <h4 className="font-display text-lg font-semibold text-white">
              Step-by-Step Breakdown
            </h4>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {latestConcept.stepByStep.map((step) => (
                <div
                  key={step.stepNumber}
                  className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4 space-y-2"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-500/20 font-mono text-xs font-semibold text-indigo-300 tabular-nums border border-indigo-500/30">
                      {step.stepNumber}
                    </span>
                    <h5 className="font-display text-sm font-semibold text-white">
                      {step.title}
                    </h5>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-300">{step.explanation}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Real-Life Examples & Misconceptions */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-blue-400" />
                <h4 className="font-display text-lg font-semibold text-white">
                  Real-Life Examples
                </h4>
              </div>
              <div className="space-y-4">
                {latestConcept.realLifeExamples.map((example, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4 space-y-2"
                  >
                    <h5 className="text-sm font-semibold text-blue-200">{example.title}</h5>
                    <p className="text-sm text-slate-300 leading-relaxed">{example.scenario}</p>
                    <p className="text-xs text-slate-400 leading-relaxed border-t border-slate-800/80 pt-2">
                      <span className="font-medium text-slate-300">How it connects:</span>{' '}
                      {example.connection}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-5">
              <div className="space-y-4">
                <h4 className="font-display text-lg font-semibold text-white">
                  Common Misconceptions
                </h4>
                <div className="space-y-3">
                  {latestConcept.commonMisconceptions.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4 space-y-2"
                    >
                      <div className="text-xs text-rose-300">
                        <span className="font-semibold">Misconception:</span> {item.myth}
                      </div>
                      <div className="text-xs text-emerald-300 leading-relaxed">
                        <span className="font-semibold">Reality:</span> {item.reality}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-800/80 pt-4 space-y-3">
                <h4 className="font-display text-sm font-semibold text-white">
                  Explore Related Topics
                </h4>
                <div className="flex flex-wrap gap-2">
                  {latestConcept.relatedTopics.map((rel) => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => void runExplanation(rel, latestConcept.mode)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-indigo-200 transition-colors hover:border-indigo-500/50 hover:bg-slate-800"
                    >
                      <span>{rel}</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl p-10 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/70 text-violet-400">
            <Lightbulb className="h-6 w-6" />
          </div>
          <h3 className="font-display text-base font-semibold text-white">
            Enter any academic topic to begin
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            Switch between Beginner-Friendly mode for intuitive analogies and Advanced mode for
            university-level depth.
          </p>
        </div>
      )}
    </div>
  );
};
