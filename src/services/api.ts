import type {
  ConceptExplanationResult,
  ExplanationMode,
  ExtractedFileResult,
  QuizDifficulty,
  QuizQuestionType,
  QuizResult,
  ShortAnswerGradeResult,
  StudyPlanDifficulty,
  StudyPlanResult,
  SummaryMode,
  SummaryResult,
} from '../types/study';

async function parseJsonSafe(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const text = await response.text();
    if (!text.trim()) return null;
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function buildCombinedSignal(externalSignal?: AbortSignal, timeoutMs = 90000): {
  signal: AbortSignal;
  cleanup: () => void;
  didTimeout: () => boolean;
} {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
    didTimeout: () => timedOut,
  };
}

async function postJson<T>(
  url: string,
  body: unknown,
  options?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<T> {
  const { signal, cleanup, didTimeout } = buildCombinedSignal(
    options?.signal,
    options?.timeoutMs ?? 90000
  );

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });

    const data = await parseJsonSafe(response);
    if (!response.ok) {
      const serverMsg = typeof data?.error === 'string' && data.error ? data.error : null;
      if (response.status === 413 && !serverMsg) {
        throw new Error(
          'The submitted payload exceeds the server request size limit (4.5 MB on Vercel serverless deployments). Please use a smaller section.'
        );
      }
      throw new Error(serverMsg || `Request failed with status ${response.status}.`);
    }
    if (!data) {
      throw new Error('The server returned an unexpected empty response. Please try again.');
    }
    return data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (didTimeout()) {
        throw new Error('The AI request timed out. Please try again.');
      }
      throw err;
    }
    if (err instanceof TypeError) {
      throw new Error('Network error while contacting the server. Please check your connection and try again.');
    }
    throw err;
  } finally {
    cleanup();
  }
}

export async function extractTextFromFile(
  file: File,
  options?: { signal?: AbortSignal }
): Promise<ExtractedFileResult> {
  const formData = new FormData();
  formData.append('file', file);

  const { signal, cleanup, didTimeout } = buildCombinedSignal(options?.signal, 120000);

  try {
    const response = await fetch('/api/extract-text', {
      method: 'POST',
      body: formData,
      signal,
    });

    const data = await parseJsonSafe(response);
    if (!response.ok) {
      const serverMsg = typeof data?.error === 'string' && data.error ? data.error : null;
      if (response.status === 413 && !serverMsg) {
        throw new Error(
          'This file exceeds the 4.5 MB upload limit on Vercel serverless deployments. Please upload a smaller PDF or split it into smaller parts.'
        );
      }
      throw new Error(serverMsg || `Failed to extract text from the uploaded file (status ${response.status}).`);
    }

    if (
      !data ||
      typeof data.extractedText !== 'string' ||
      (data.fileType !== 'txt' && data.fileType !== 'pdf') ||
      typeof data.fileName !== 'string'
    ) {
      throw new Error('The server returned an invalid file extraction payload. Please retry the upload.');
    }

    return data as unknown as ExtractedFileResult;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (didTimeout()) {
        throw new Error('PDF processing took too long and timed out. Please try a smaller PDF or retry.');
      }
      throw err;
    }
    if (err instanceof TypeError) {
      throw new Error('Network connection was interrupted during PDF upload. Please try again.');
    }
    throw err;
  } finally {
    cleanup();
  }
}

export function requestSummary(
  params: {
    text: string;
    mode: SummaryMode;
    title?: string;
  },
  options?: { signal?: AbortSignal }
): Promise<SummaryResult> {
  return postJson<SummaryResult>('/api/summarize', params, options);
}

export function requestQuiz(params: {
  topicOrNotes: string;
  questionType: QuizQuestionType;
  difficulty: QuizDifficulty;
  count: number;
}): Promise<QuizResult> {
  return postJson<QuizResult>('/api/quiz', params);
}

export function requestShortAnswerGrade(params: {
  question: string;
  correctAnswer: string;
  userAnswer: string;
}): Promise<ShortAnswerGradeResult> {
  return postJson<ShortAnswerGradeResult>('/api/quiz/grade', params);
}

export function requestConceptExplanation(params: {
  topic: string;
  mode: ExplanationMode;
  context?: string;
}): Promise<ConceptExplanationResult> {
  return postJson<ConceptExplanationResult>('/api/explain', params);
}

export function requestStudyPlan(params: {
  subjects: string[];
  topics: string;
  examDate: string;
  dailyHours: number;
  difficulty: StudyPlanDifficulty;
}): Promise<StudyPlanResult> {
  return postJson<StudyPlanResult>('/api/study-plan', params);
}

export function requestChatReply(params: {
  history: Array<{ role: 'user' | 'model'; text: string }>;
  message: string;
}): Promise<{ reply: string; suggestedFollowUps: string[] }> {
  return postJson<{ reply: string; suggestedFollowUps: string[] }>('/api/chat', params);
}
