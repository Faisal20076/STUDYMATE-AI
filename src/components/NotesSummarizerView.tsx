import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  Copy,
  Download,
  FileText,
  FileUp,
  Lightbulb,
  Loader2,
  Trash2,
} from 'lucide-react';
import { extractTextFromFile, requestSummary } from '../services/api';
import type { NotesDraftState } from '../hooks/useStudyWorkspace';
import type { SummaryMode, SummaryResult } from '../types/study';
import { FormattedText } from './FormattedText';

interface NotesSummarizerViewProps {
  notesDraft: NotesDraftState;
  onUpdateNotesDraft: (
    updater: Partial<NotesDraftState> | ((prev: NotesDraftState) => NotesDraftState)
  ) => void;
  latestSummary: SummaryResult | null;
  onSaveSummary: (summary: SummaryResult) => void;
  onCreateQuizFromNotes: (notesText: string) => void;
  onExplainConcept: (topic: string) => void;
}

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function countWordsFast(value: string): number {
  let count = 0;
  let inWord = false;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    const isSpace = code === 32 || code === 10 || code === 13 || code === 9;
    if (isSpace) {
      inWord = false;
    } else if (!inWord) {
      inWord = true;
      count++;
    }
  }
  return count;
}

export const NotesSummarizerView: React.FC<NotesSummarizerViewProps> = ({
  notesDraft,
  onUpdateNotesDraft,
  latestSummary,
  onSaveSummary,
  onCreateQuizFromNotes,
  onExplainConcept,
}) => {
  const title = typeof notesDraft.title === 'string' ? notesDraft.title : '';
  const notesText = typeof notesDraft.text === 'string' ? notesDraft.text : '';
  const mode = notesDraft.mode ?? 'concise';
  const uploadedFileMeta = notesDraft.fileMeta ?? null;

  const [isExtracting, setIsExtracting] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const inFlightLockRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      inFlightLockRef.current = false;
    };
  }, []);

  const wordCount = useMemo(() => countWordsFast(notesText), [notesText]);
  const charCount = notesText.length;

  const handleFileProcess = async (file: File) => {
    if (inFlightLockRef.current || isExtracting || isSummarizing) {
      return;
    }

    const lowerName = file.name.toLowerCase();
    const isSupportedExt =
      lowerName.endsWith('.pdf') || lowerName.endsWith('.txt') || lowerName.endsWith('.md');
    const isSupportedMime =
      file.type === 'application/pdf' ||
      file.type === 'text/plain' ||
      file.type === 'text/markdown';

    if (!isSupportedExt && !isSupportedMime) {
      setError('Unsupported file format. Please upload a .txt or .pdf file.');
      return;
    }

    if (file.size === 0) {
      setError('The selected file is empty.');
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setError('File size exceeds the 25 MB upload limit. Please select a smaller PDF or TXT file.');
      return;
    }

    inFlightLockRef.current = true;
    setError(null);
    setIsExtracting(true);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const extracted = await extractTextFromFile(file, { signal: controller.signal });
      if (controller.signal.aborted) return;

      onUpdateNotesDraft((prev) => ({
        ...prev,
        text: extracted.extractedText,
        title: prev.title.trim() ? prev.title : file.name.replace(/\.(txt|pdf|md)$/i, ''),
        fileMeta: {
          fileName: extracted.fileName,
          fileType: (extracted.fileType || 'pdf').toUpperCase(),
          pageCount: extracted.pageCount,
          extractionMethod:
            extracted.extractionMethod === 'gemini-ocr'
              ? 'AI OCR extraction'
              : 'Direct text extraction',
        },
      }));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setError(err instanceof Error ? err.message : 'Failed to extract text from file.');
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      inFlightLockRef.current = false;
      setIsExtracting(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void handleFileProcess(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (inFlightLockRef.current || isExtracting || isSummarizing) {
      return;
    }
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileProcess(file);
    }
  };

  const handleSummarize = async (requestedMode: SummaryMode = mode) => {
    if (inFlightLockRef.current || isExtracting || isSummarizing) {
      return;
    }

    setError(null);
    const trimmedText = notesText.trim();
    if (trimmedText.length < 10) {
      setError('Please paste at least 10 characters of text or upload a TXT/PDF file.');
      return;
    }

    inFlightLockRef.current = true;
    onUpdateNotesDraft({ mode: requestedMode });
    setIsSummarizing(true);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const result = await requestSummary(
        {
          text: trimmedText.slice(0, 60000),
          mode: requestedMode,
          title: title.trim() || undefined,
        },
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      onSaveSummary(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      // Extracted notesText remains untouched in notesDraft on failure
      setError(err instanceof Error ? err.message : 'Failed to summarize notes.');
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      inFlightLockRef.current = false;
      setIsSummarizing(false);
    }
  };

  const handleCopySummary = async () => {
    if (!latestSummary) return;
    const formatted = [
      `${latestSummary.title} (${latestSummary.subject})`,
      '',
      'SUMMARY:',
      latestSummary.summary,
      '',
      'BULLET-POINT NOTES:',
      ...latestSummary.bulletPoints.map((b) => `- ${b}`),
      '',
      'KEY CONCEPTS:',
      ...latestSummary.keyConcepts.map((c) => `- ${c.term}: ${c.definition}`),
      '',
      `KEYWORDS: ${latestSummary.keywords.join(', ')}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy to clipboard.');
    }
  };

  const handleDownloadTxt = () => {
    if (!latestSummary) return;
    const content = [
      `${latestSummary.title}`,
      `Subject: ${latestSummary.subject}`,
      `Format: ${latestSummary.mode}`,
      '',
      '=== SUMMARY ===',
      latestSummary.summary,
      '',
      '=== BULLET-POINT NOTES ===',
      ...latestSummary.bulletPoints.map((b) => `• ${b}`),
      '',
      '=== IMPORTANT CONCEPTS ===',
      ...latestSummary.keyConcepts.map((c) => `${c.term}: ${c.definition}`),
      '',
      '=== KEYWORDS ===',
      latestSummary.keywords.join(', '),
      '',
      '=== STUDY TIP ===',
      latestSummary.studyTip,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${latestSummary.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-summary.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-2xl font-bold text-white">Notes Summarizer</h2>
        <p className="text-sm text-slate-400">
          Upload a TXT or PDF document or paste your notes to generate concise summaries, detailed
          explanations, bullet points, and key concepts.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
            <span>{error}</span>
          </div>
          {notesText.trim().length >= 10 && !isSummarizing && (
            <button
              type="button"
              onClick={() => void handleSummarize(mode)}
              className="rounded-lg border border-rose-400/40 bg-rose-900/50 px-3 py-1.5 text-xs font-medium text-rose-100 hover:bg-rose-800/60 whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Retry Summarization
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Input & Upload Column */}
        <div className="xl:col-span-5 glass-panel rounded-2xl p-5 sm:p-6 space-y-5">
          {/* File Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isExtracting && !isSummarizing) {
                setDragActive(true);
              }
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`rounded-xl border border-dashed p-5 text-center transition-colors ${
              dragActive
                ? 'border-indigo-400 bg-indigo-500/10'
                : 'border-slate-700/80 bg-slate-900/40 hover:border-slate-600'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.pdf,text/plain,application/pdf"
              disabled={isExtracting || isSummarizing}
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="flex flex-col items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                {isExtracting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <FileUp className="h-5 w-5" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-200">
                  {isExtracting
                    ? 'Extracting text from file...'
                    : 'Drop a TXT or PDF file here'}
                </p>
                <p className="text-xs text-slate-400">
                  Maximum file size 25 MB · Text is extracted automatically
                </p>
              </div>
              <button
                type="button"
                disabled={isExtracting || isSummarizing}
                onClick={() => fileInputRef.current?.click()}
                className="mt-1 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-50"
              >
                Choose File
              </button>
            </div>
          </div>

          {uploadedFileMeta && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-500/25 bg-indigo-950/30 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-indigo-200 truncate">
                  {uploadedFileMeta.fileName}
                </div>
                <div className="text-slate-400">
                  {uploadedFileMeta.fileType}
                  {uploadedFileMeta.pageCount ? ` · ${uploadedFileMeta.pageCount} pages` : ''} ·{' '}
                  {uploadedFileMeta.extractionMethod}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateNotesDraft({ fileMeta: null })}
                aria-label="Dismiss file metadata"
                className="text-slate-400 hover:text-white"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="notes-title" className="block text-xs font-medium text-slate-300">
              Topic or Lecture Title (Optional)
            </label>
            <input
              id="notes-title"
              type="text"
              value={title}
              onChange={(e) => onUpdateNotesDraft({ title: e.target.value })}
              placeholder="e.g., Week 4: Neurotransmission & Synapses"
              className="w-full rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="notes-textarea" className="text-xs font-medium text-slate-300">
                Study Notes
              </label>
              <div className="flex items-center gap-3 text-xs text-slate-400 tabular-nums">
                <span>{wordCount} words</span>
                <span aria-hidden="true">·</span>
                <span>{charCount} chars</span>
                {notesText && (
                  <button
                    type="button"
                    onClick={() => onUpdateNotesDraft({ text: '', fileMeta: null })}
                    className="text-slate-400 hover:text-rose-300 transition-colors"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <textarea
              id="notes-textarea"
              rows={10}
              value={notesText}
              onChange={(e) => onUpdateNotesDraft({ text: e.target.value })}
              placeholder="Paste your lecture notes, textbook excerpts, or extracted PDF content here..."
              className="w-full resize-y rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-3 text-sm leading-relaxed text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-300">Summary Format</span>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-900/80 p-1 border border-slate-800">
              {(
                [
                  { id: 'concise', label: 'Concise' },
                  { id: 'detailed', label: 'Detailed' },
                  { id: 'bullets', label: 'Bullet Notes' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onUpdateNotesDraft({ mode: option.id })}
                  className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === option.id
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={isSummarizing || isExtracting}
            onClick={() => void handleSummarize(mode)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSummarizing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating Study Summary...</span>
              </>
            ) : (
              <>
                <FileText className="h-4 w-4" />
                <span>Summarize Notes</span>
              </>
            )}
          </button>
        </div>

        {/* Summary Output Column */}
        <div className="xl:col-span-7 glass-panel rounded-2xl p-5 sm:p-6">
          {isSummarizing ? (
            <div className="space-y-5 animate-pulse">
              <div className="h-6 w-2/3 rounded-lg bg-slate-800" />
              <div className="h-4 w-1/3 rounded-lg bg-slate-800" />
              <div className="space-y-2.5 pt-2">
                <div className="h-4 w-full rounded bg-slate-800/80" />
                <div className="h-4 w-11/12 rounded bg-slate-800/80" />
                <div className="h-4 w-4/5 rounded bg-slate-800/80" />
              </div>
              <div className="space-y-2 pt-3">
                <div className="h-4 w-5/6 rounded bg-slate-800/70" />
                <div className="h-4 w-3/4 rounded bg-slate-800/70" />
                <div className="h-4 w-4/5 rounded bg-slate-800/70" />
              </div>
            </div>
          ) : latestSummary ? (
            <div className="space-y-6">
              {/* Output Header */}
              <div className="flex flex-col gap-4 border-b border-slate-800/80 pb-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="text-xs text-indigo-300">
                    {latestSummary.subject} ·{' '}
                    {latestSummary.mode === 'bullets'
                      ? 'Bullet-Point Notes'
                      : latestSummary.mode === 'detailed'
                        ? 'Detailed Summary'
                        : 'Concise Summary'}
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">
                    {latestSummary.title}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopySummary()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadTxt}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export TXT</span>
                  </button>
                </div>
              </div>

              {/* Quick Mode Switcher if notesText is loaded */}
              {notesText.trim().length >= 10 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900/50 border border-slate-800/80 px-3.5 py-2.5">
                  <span className="text-xs text-slate-400">
                    Regenerate in another style:
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(['concise', 'detailed', 'bullets'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => void handleSummarize(m)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                          latestSummary.mode === m
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {m === 'concise' ? 'Concise' : m === 'detailed' ? 'Detailed' : 'Bullets'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Core Summary */}
              <div className="space-y-2.5">
                <h4 className="font-display text-sm font-semibold text-white">Summary</h4>
                <FormattedText text={latestSummary.summary} />
              </div>

              {/* Bullet-Point Notes */}
              {(latestSummary.bulletPoints ?? []).length > 0 && (
                <div className="space-y-3 border-t border-slate-800/80 pt-5">
                  <h4 className="font-display text-sm font-semibold text-white">
                    Bullet-Point Notes
                  </h4>
                  <ul className="space-y-2.5">
                    {(latestSummary.bulletPoints ?? []).map((point, index) => (
                      <li key={index} className="flex items-start gap-3 text-sm text-slate-300">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                        <span className="leading-relaxed">{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Key Concepts */}
              {(latestSummary.keyConcepts ?? []).length > 0 && (
                <div className="space-y-3 border-t border-slate-800/80 pt-5">
                  <h4 className="font-display text-sm font-semibold text-white">
                    Important Concepts
                  </h4>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(latestSummary.keyConcepts ?? []).map((concept, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-indigo-200">
                            {concept.term}
                          </span>
                          <button
                            type="button"
                            onClick={() => onExplainConcept(concept.term)}
                            title="Explain this concept in detail"
                            className="text-xs text-slate-400 hover:text-indigo-300 inline-flex items-center gap-1 shrink-0"
                          >
                            <Lightbulb className="h-3.5 w-3.5" />
                            <span>Explain</span>
                          </button>
                        </div>
                        <p className="text-xs leading-relaxed text-slate-400">
                          {concept.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Keywords (unboxed inline interactive links) */}
              {(latestSummary.keywords ?? []).length > 0 && (
                <div className="space-y-2 border-t border-slate-800/80 pt-5">
                  <h4 className="font-display text-sm font-semibold text-white">Keywords</h4>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-300">
                    {(latestSummary.keywords ?? []).map((keyword, idx) => (
                      <React.Fragment key={`${keyword}-${idx}`}>
                        {idx > 0 && (
                          <span className="text-slate-600" aria-hidden="true">
                            ·
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onExplainConcept(keyword)}
                          className="text-indigo-300 hover:text-indigo-200 hover:underline underline-offset-4 transition-colors"
                        >
                          {keyword}
                        </button>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}

              {/* Study Tip & Next Action */}
              <div className="flex flex-col gap-4 rounded-xl border border-indigo-500/20 bg-indigo-950/20 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-indigo-300">Study Tip</div>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {latestSummary.studyTip}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onCreateQuizFromNotes(
                      notesText.trim() || `${latestSummary.title}\n\n${latestSummary.summary}`
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 whitespace-nowrap shrink-0"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>Quiz Me on This</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[400px] flex-col items-center justify-center text-center px-4 space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/70 text-indigo-400">
                <FileText className="h-6 w-6" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="font-display text-base font-semibold text-white">
                  Your structured study guide appears here
                </h3>
                <p className="text-xs leading-relaxed text-slate-400">
                  Paste your notes or upload a TXT or PDF file on the left, select your preferred
                  summary style, and generate key concepts and revision notes.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
