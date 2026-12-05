import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type {
  ChatReplyResult,
  ChatTurn,
  ConceptExplanationResult,
  ExplanationMode,
  QuizDifficulty,
  QuizQuestionType,
  QuizResult,
  ShortAnswerGradeResult,
  StudyPlanDifficulty,
  StudyPlanResult,
  SummaryMode,
  SummaryResult,
} from './types.ts';

const DEFAULT_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

export class ApiServiceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'ApiServiceError';
    this.statusCode = statusCode;
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ApiServiceError(
      'GEMINI_API_KEY is not configured on the server. Please add your API key in Settings > Secrets.',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractReadableMessage(raw: string): string {
  const trimmed = raw.trim();
  const candidates = [trimmed];
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as { error?: { message?: string }; message?: string };
      if (parsed?.error?.message) return parsed.error.message;
      if (parsed?.message) return parsed.message;
    } catch {
      // Not valid JSON
    }
  }
  return trimmed;
}

function getErrorStatusCode(error: unknown): number {
  if (error instanceof ApiServiceError) {
    return error.statusCode;
  }
  if (error && typeof error === 'object' && 'status' in error) {
    const numeric = Number((error as { status?: unknown }).status);
    if (Number.isFinite(numeric) && numeric >= 400 && numeric < 600) {
      return numeric;
    }
  }
  const rawMessage = error instanceof Error ? error.message : String(error);
  const statusMatch = rawMessage.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  return statusMatch ? Number(statusMatch[1]) : 500;
}

function mapGeminiError(error: unknown): ApiServiceError {
  if (error instanceof ApiServiceError) {
    return error;
  }

  const rawMessage = error instanceof Error ? error.message : String(error);
  const readableMessage = extractReadableMessage(rawMessage);
  const status = getErrorStatusCode(error);

  console.error('[GeminiService] Request failed:', { status, message: readableMessage });

  if (rawMessage.includes('API_KEY_INVALID') || status === 401) {
    return new ApiServiceError(
      'The configured Gemini API key appears invalid. Please verify it in Settings > Secrets.',
      401
    );
  }
  if (rawMessage.includes('PERMISSION_DENIED') || status === 403) {
    return new ApiServiceError(
      'Gemini API access was denied. Please check your API key permissions in Settings > Secrets.',
      403
    );
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return new ApiServiceError(
      'Gemini API rate limit or quota exceeded. Please wait a moment and try again.',
      429
    );
  }
  if (rawMessage.includes('UNAVAILABLE') || status === 503) {
    return new ApiServiceError(
      'Gemini AI is temporarily experiencing high demand. Your text is preserved — please try again in a moment.',
      503
    );
  }
  if (rawMessage.includes('NOT_FOUND') || status === 404) {
    return new ApiServiceError(
      'The requested AI model is currently unavailable. Please try again shortly.',
      404
    );
  }

  return new ApiServiceError(
    readableMessage || 'An unexpected error occurred while communicating with Gemini AI.',
    status >= 400 && status < 600 ? status : 500
  );
}

async function withRetry<T>(fn: (model: string) => Promise<T>, retries = 1): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn(DEFAULT_MODEL);
    } catch (error) {
      lastError = error;
      const status = getErrorStatusCode(error);
      const msg = error instanceof Error ? error.message : String(error);
      const isTransient =
        status === 429 ||
        status === 503 ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('ECONNRESET') ||
        msg.includes('ETIMEDOUT');

      if (!isTransient) {
        throw mapGeminiError(error);
      }

      if (attempt < retries) {
        const delayMs = 700 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }

  // If the primary model is experiencing high demand (503/429), try the lite model once
  const finalStatus = getErrorStatusCode(lastError);
  if (finalStatus === 503 || finalStatus === 429) {
    try {
      console.warn(
        `[GeminiService] Primary model ${DEFAULT_MODEL} returned ${finalStatus}; retrying once with ${FALLBACK_MODEL}.`
      );
      return await fn(FALLBACK_MODEL);
    } catch (fallbackError) {
      throw mapGeminiError(fallbackError);
    }
  }

  throw mapGeminiError(lastError);
}

function getResponseTextOrThrow(
  response: {
    text?: string;
    candidates?: Array<{ finishReason?: string }>;
  },
  fallbackError: string
): string {
  const finishReason = response.candidates?.[0]?.finishReason;
  const text = response.text;

  if (finishReason === 'MAX_TOKENS') {
    throw new ApiServiceError(
      'The AI response was cut short due to length limits. Try summarizing a smaller section or using Concise mode.',
      502
    );
  }
  if (finishReason === 'SAFETY' || finishReason === 'RECITATION') {
    throw new ApiServiceError(
      'The AI could not process this content due to safety or policy filters.',
      422
    );
  }
  if (!text || !text.trim()) {
    throw new ApiServiceError(fallbackError, 502);
  }
  return text;
}

function parseJsonResponse<T>(
  responseOrText:
    | string
    | undefined
    | { text?: string; candidates?: Array<{ finishReason?: string }> },
  fallbackError: string
): T {
  const rawText =
    typeof responseOrText === 'string' || responseOrText === undefined
      ? responseOrText
      : getResponseTextOrThrow(responseOrText, fallbackError);

  if (!rawText || !rawText.trim()) {
    throw new ApiServiceError(fallbackError, 502);
  }

  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Attempt balanced JSON object/array extraction if extra prose surrounded the JSON
    const objStart = cleaned.indexOf('{');
    const objEnd = cleaned.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      try {
        return JSON.parse(cleaned.slice(objStart, objEnd + 1)) as T;
      } catch {
        // Fall through
      }
    }
    const arrStart = cleaned.indexOf('[');
    const arrEnd = cleaned.lastIndexOf(']');
    if (arrStart !== -1 && arrEnd > arrStart) {
      try {
        return JSON.parse(cleaned.slice(arrStart, arrEnd + 1)) as T;
      } catch {
        // Fall through
      }
    }

    console.error('[GeminiService] Failed to parse JSON response:', cleaned.slice(0, 400));
    throw new ApiServiceError(
      'The AI returned an unexpected response format. Please try again.',
      502
    );
  }
}

export async function extractPdfTextWithGemini(pdfBuffer: Buffer): Promise<string> {
  const ai = getAiClient();
  const base64Data = pdfBuffer.toString('base64');

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: base64Data,
            },
          },
          {
            text: 'Extract all readable study text, headings, formulas, and bullet points from this PDF document cleanly. Preserve logical structure without adding commentary.',
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const extracted = response.text?.trim() ?? '';
    if (!extracted) {
      throw new ApiServiceError('No readable text could be extracted from this PDF.', 422);
    }
    return extracted;
  });
}

export async function summarizeNotes(params: {
  text: string;
  mode: SummaryMode;
  title?: string;
}): Promise<SummaryResult> {
  const ai = getAiClient();
  const { text, mode, title } = params;

  const modeGuidance =
    mode === 'concise'
      ? 'Produce a crisp, high-signal concise summary (1-3 focused paragraphs depending on document length) capturing the core details and essential relationships.'
      : mode === 'detailed'
        ? 'Produce a comprehensive, thorough summary (3-6 well-structured paragraphs, scaled appropriately to the source length) explaining key details, arguments, evidence, and nuances.'
        : 'Produce a brief framing overview in the summary field, and make the bulletPoints array thorough, structured, and easy to review.';

  const prompt = [
    title ? `Document Title/Topic: ${title}` : 'Infer an accurate title from the document.',
    `Requested Summary Mode: ${mode}`,
    modeGuidance,
    'Extract structured bullet points, important concepts/details (term + clear definition or context), essential keywords, and one practical study or follow-up tip.',
    'Stay strictly faithful to the provided text—even if the document is short or non-lecture material such as a certificate, syllabus, or handout.',
    '',
    '--- DOCUMENT TEXT ---',
    text.slice(0, 45000),
  ].join('\n');

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are STUDYMATE AI, an expert academic and document study assistant. Summarize the provided text accurately, preserve factual fidelity, and always return valid JSON matching the requested schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: 'Clear title for the document.' },
            subject: { type: Type.STRING, description: 'Subject, category, or discipline.' },
            summary: { type: Type.STRING, description: 'Main summary text tailored to the requested mode.' },
            bulletPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Structured bullet-point takeaways (3 to 10 points).',
            },
            keyConcepts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                },
                required: ['term', 'definition'],
              },
              description: 'Important concepts, entities, or terms and their definitions/details (2 to 8 items).',
            },
            keywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '4 to 12 essential keywords or terms from the document.',
            },
            studyTip: {
              type: Type.STRING,
              description: 'One practical, specific retention, review, or next-step tip.',
            },
          },
          required: ['title', 'subject', 'summary', 'bulletPoints', 'keyConcepts', 'keywords', 'studyTip'],
        },
      },
    });

    const parsed = parseJsonResponse<Partial<Omit<SummaryResult, 'mode'>>>(
      response,
      'Failed to generate summary from Gemini AI.'
    );

    const normalizedSummary = typeof parsed.summary === 'string' ? parsed.summary.trim() : '';
    const normalizedBullets = Array.isArray(parsed.bulletPoints)
      ? parsed.bulletPoints.map((b) => String(b).trim()).filter(Boolean)
      : [];

    if (!normalizedSummary && normalizedBullets.length === 0) {
      throw new ApiServiceError(
        'Gemini returned an empty summary for this text. Please try again.',
        502
      );
    }

    return {
      title: (typeof parsed.title === 'string' && parsed.title.trim()) || title || 'Study Summary',
      subject: (typeof parsed.subject === 'string' && parsed.subject.trim()) || 'General Studies',
      mode,
      summary: normalizedSummary || normalizedBullets.join('\n'),
      bulletPoints: normalizedBullets,
      keyConcepts: Array.isArray(parsed.keyConcepts)
        ? parsed.keyConcepts
            .filter((c): c is { term: string; definition: string } =>
              Boolean(c && typeof c.term === 'string' && typeof c.definition === 'string')
            )
            .map((c) => ({ term: c.term.trim(), definition: c.definition.trim() }))
        : [],
      keywords: Array.isArray(parsed.keywords)
        ? parsed.keywords.map((k) => String(k).trim()).filter(Boolean)
        : [],
      studyTip:
        (typeof parsed.studyTip === 'string' && parsed.studyTip.trim()) ||
        'Review the bullet points and test your recall with a quick practice quiz.',
    };
  });
}

export async function generateQuiz(params: {
  topicOrNotes: string;
  questionType: QuizQuestionType;
  difficulty: QuizDifficulty;
  count: number;
}): Promise<QuizResult> {
  const ai = getAiClient();
  const { topicOrNotes, questionType, difficulty, count } = params;

  const typeInstructions =
    questionType === 'mcq'
      ? 'All questions must have type "mcq" with exactly 4 distinct options in the options array, and correctAnswer matching one of the options verbatim.'
      : questionType === 'true_false'
        ? 'All questions must have type "true_false" with options ["True", "False"], and correctAnswer equal to "True" or "False".'
        : questionType === 'short_answer'
          ? 'All questions must have type "short_answer" with an empty options array [], and correctAnswer containing a concise model answer (1-2 sentences).'
          : 'Mix question types across "mcq" (4 options), "true_false" (options ["True", "False"]), and "short_answer" (empty options []).';

  const prompt = [
    `Create a ${difficulty}-level academic quiz with exactly ${count} questions.`,
    typeInstructions,
    'Every question must include a clear explanation of why the answer is right.',
    '',
    '--- TOPIC OR STUDY MATERIAL ---',
    topicOrNotes.slice(0, 35000),
  ].join('\n');

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are STUDYMATE AI, an academic assessment designer. Write unambiguous, rigorous questions that test genuine understanding rather than trivial wording.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            quizTitle: { type: Type.STRING },
            subject: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  type: {
                    type: Type.STRING,
                    description: 'Must be one of: mcq, true_false, short_answer',
                  },
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctAnswer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['id', 'type', 'question', 'options', 'correctAnswer', 'explanation'],
              },
            },
          },
          required: ['quizTitle', 'subject', 'questions'],
        },
      },
    });

    const parsed = parseJsonResponse<{
      quizTitle: string;
      subject: string;
      questions: Array<{
        id: string;
        type: string;
        question: string;
        options: string[];
        correctAnswer: string;
        explanation: string;
      }>;
    }>(response, 'Failed to generate quiz questions.');

    const normalizedQuestions = (parsed.questions || []).slice(0, count).map((q, idx) => {
      const normalizedType =
        q.type === 'true_false' || q.type === 'short_answer' || q.type === 'mcq'
          ? q.type
          : questionType === 'mixed'
            ? 'mcq'
            : questionType;

      let options = Array.isArray(q.options) ? q.options : [];
      if (normalizedType === 'true_false') {
        options = ['True', 'False'];
      } else if (normalizedType === 'short_answer') {
        options = [];
      }

      return {
        id: q.id || `q-${idx + 1}`,
        type: normalizedType,
        question: q.question,
        options,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
      };
    });

    if (normalizedQuestions.length === 0) {
      throw new ApiServiceError('No quiz questions were generated. Please refine your input.', 502);
    }

    return {
      quizTitle: parsed.quizTitle,
      subject: parsed.subject,
      difficulty,
      questions: normalizedQuestions,
    };
  });
}

export async function gradeShortAnswer(params: {
  question: string;
  correctAnswer: string;
  userAnswer: string;
}): Promise<ShortAnswerGradeResult> {
  const ai = getAiClient();
  const { question, correctAnswer, userAnswer } = params;

  if (!userAnswer.trim()) {
    return {
      isCorrect: false,
      score: 0,
      feedback: 'No answer was provided.',
    };
  }

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents: [
        `Question: ${question}`,
        `Reference Answer: ${correctAnswer}`,
        `Student Answer: ${userAnswer}`,
        'Evaluate whether the student answer demonstrates understanding of the core concept.',
      ].join('\n'),
      config: {
        systemInstruction:
          'You are a fair academic grader. Grant full credit (isCorrect: true, score: 1) if the core concept is accurately stated even if worded differently; partial credit (score: 0.5, isCorrect: false) if partially right; 0 if incorrect.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isCorrect: { type: Type.BOOLEAN },
            score: { type: Type.NUMBER, description: 'Score between 0 and 1 (0, 0.5, or 1).' },
            feedback: { type: Type.STRING, description: '1-2 sentence constructive feedback.' },
          },
          required: ['isCorrect', 'score', 'feedback'],
        },
      },
    });

    return parseJsonResponse<ShortAnswerGradeResult>(
      response,
      'Could not evaluate short answer.'
    );
  });
}

export async function explainConcept(params: {
  topic: string;
  mode: ExplanationMode;
  context?: string;
}): Promise<ConceptExplanationResult> {
  const ai = getAiClient();
  const { topic, mode, context } = params;

  const modePrompt =
    mode === 'beginner'
      ? 'Explain in plain, intuitive, beginner-friendly language using everyday analogies and minimal jargon (defining any essential technical term immediately).'
      : 'Explain at an advanced university/specialist level with rigorous terminology, underlying formal principles, edge cases, and deeper analytical mechanics.';

  const prompt = [
    `Academic Topic: ${topic}`,
    context ? `Student Focus/Course Context: ${context}` : '',
    `Explanation Mode: ${mode}`,
    modePrompt,
    'Provide: an overview, a clear step-by-step explanation (4-6 steps), 2-3 concrete real-life examples with scenario and connection, 2 common misconceptions (myth vs reality), and 4-6 related topics to explore next.',
  ]
    .filter(Boolean)
    .join('\n');

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        thinkingConfig: {
          thinkingLevel:
            model === DEFAULT_MODEL && mode === 'advanced'
              ? ThinkingLevel.MEDIUM
              : ThinkingLevel.LOW,
        },
        systemInstruction:
          'You are STUDYMATE AI, a gifted educator who excels at breaking down complex academic ideas cleanly with concrete examples.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            topic: { type: Type.STRING },
            subject: { type: Type.STRING },
            overview: { type: Type.STRING },
            stepByStep: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  stepNumber: { type: Type.INTEGER },
                  title: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                },
                required: ['stepNumber', 'title', 'explanation'],
              },
            },
            realLifeExamples: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  scenario: { type: Type.STRING },
                  connection: { type: Type.STRING },
                },
                required: ['title', 'scenario', 'connection'],
              },
            },
            commonMisconceptions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  myth: { type: Type.STRING },
                  reality: { type: Type.STRING },
                },
                required: ['myth', 'reality'],
              },
            },
            relatedTopics: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'topic',
            'subject',
            'overview',
            'stepByStep',
            'realLifeExamples',
            'commonMisconceptions',
            'relatedTopics',
          ],
        },
      },
    });

    const parsed = parseJsonResponse<Omit<ConceptExplanationResult, 'mode'>>(
      response,
      'Failed to explain concept.'
    );
    return {
      ...parsed,
      stepByStep: Array.isArray(parsed.stepByStep) ? parsed.stepByStep : [],
      realLifeExamples: Array.isArray(parsed.realLifeExamples) ? parsed.realLifeExamples : [],
      commonMisconceptions: Array.isArray(parsed.commonMisconceptions)
        ? parsed.commonMisconceptions
        : [],
      relatedTopics: Array.isArray(parsed.relatedTopics) ? parsed.relatedTopics : [],
      mode,
    };
  });
}

export async function generateStudyPlan(params: {
  subjects: string[];
  topics: string;
  examDate: string;
  dailyHours: number;
  difficulty: StudyPlanDifficulty;
  currentDate: string;
}): Promise<StudyPlanResult> {
  const ai = getAiClient();
  const { subjects, topics, examDate, dailyHours, difficulty, currentDate } = params;

  const startMs = new Date(currentDate).setHours(0, 0, 0, 0);
  const examMs = new Date(examDate).setHours(0, 0, 0, 0);
  const rawDays = Math.max(1, Math.ceil((examMs - startMs) / (1000 * 60 * 60 * 24)));
  const scheduledDaysCount = Math.min(rawDays, 10);

  const prompt = [
    `Today's Date: ${currentDate}`,
    `Exam Date: ${examDate} (${rawDays} days remaining).`,
    `Generate a realistic, balanced ${scheduledDaysCount}-day daily schedule leading up to the exam (if more than ${scheduledDaysCount} days remain, structure the next ${scheduledDaysCount} days as the core actionable cycle with built-in spaced repetition).`,
    `Subjects: ${subjects.join(', ')}`,
    `Priority Topics: ${topics}`,
    `Available Daily Study Hours: ${dailyHours} hours/day (total ~${Math.round(dailyHours * 60)} minutes/day).`,
    `Study Intensity / Difficulty Preference: ${difficulty}`,
    'Every day MUST include explicit study sessions, short restorative breaks (type: "break"), active practice/self-testing (type: "practice"), and dedicated revision sessions (type: "revision").',
    'Include realistic time slots (e.g., "09:00 - 09:50"), concrete learning objectives, and durationMinutes.',
  ].join('\n');

  return withRetry(async (model) => {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          'You are STUDYMATE AI, an evidence-based academic coach specializing in spaced repetition, Pomodoro/deep-work blocks, and exam readiness.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            planTitle: { type: Type.STRING },
            summary: { type: Type.STRING },
            days: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  dayNumber: { type: Type.INTEGER },
                  dateLabel: { type: Type.STRING },
                  focusTheme: { type: Type.STRING },
                  sessions: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        timeSlot: { type: Type.STRING },
                        title: { type: Type.STRING },
                        subject: { type: Type.STRING },
                        type: {
                          type: Type.STRING,
                          description: 'One of: study, break, revision, practice',
                        },
                        durationMinutes: { type: Type.INTEGER },
                        objective: { type: Type.STRING },
                      },
                      required: [
                        'id',
                        'timeSlot',
                        'title',
                        'subject',
                        'type',
                        'durationMinutes',
                        'objective',
                      ],
                    },
                  },
                },
                required: ['dayNumber', 'dateLabel', 'focusTheme', 'sessions'],
              },
            },
            examTips: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['planTitle', 'summary', 'days', 'examTips'],
        },
      },
    });

    const parsed = parseJsonResponse<{
      planTitle: string;
      summary: string;
      days: StudyPlanResult['days'];
      examTips: string[];
    }>(response, 'Failed to generate study plan.');

    const normalizedDays = (parsed.days || []).map((day, dIdx) => ({
      ...day,
      dayNumber: day.dayNumber || dIdx + 1,
      sessions: (day.sessions || []).map((session, sIdx) => ({
        ...session,
        id: session.id || `d${dIdx + 1}-s${sIdx + 1}`,
        type:
          session.type === 'break' ||
          session.type === 'revision' ||
          session.type === 'practice' ||
          session.type === 'study'
            ? session.type
            : 'study',
      })),
    }));

    return {
      planTitle: parsed.planTitle,
      summary: parsed.summary,
      examDate,
      daysRemaining: rawDays,
      dailyHours,
      difficulty,
      days: normalizedDays,
      examTips: parsed.examTips || [],
    };
  });
}

export async function chatWithTutor(params: {
  history: ChatTurn[];
  message: string;
}): Promise<ChatReplyResult> {
  const ai = getAiClient();
  const { history, message } = params;

  const formattedHistory = history.slice(-20).map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }],
  }));

  return withRetry(async (model) => {
    const chat = ai.chats.create({
      model,
      history: formattedHistory,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: [
          'You are STUDYMATE AI Tutor, an encouraging and rigorous academic learning companion.',
          'Answer academic questions clearly and accurately. Whenever solving a problem or explaining a multi-part concept, break down the reasoning step by step.',
          'Use clean formatting with short paragraphs, numbered steps, and bold key terms where helpful.',
          'Also provide 3 concise, relevant follow-up questions the student might want to ask next.',
        ].join(' '),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'Full step-by-step academic response to the student.',
            },
            suggestedFollowUps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 concise follow-up questions the student could ask next.',
            },
          },
          required: ['reply', 'suggestedFollowUps'],
        },
      },
    });

    const response = await chat.sendMessage({ message });
    const parsed = parseJsonResponse<Partial<ChatReplyResult>>(
      response,
      'Failed to receive a response from AI Study Chat.'
    );
    return {
      reply: parsed.reply?.trim() || 'I could not generate an answer for that question. Please try rephrasing it.',
      suggestedFollowUps: Array.isArray(parsed.suggestedFollowUps)
        ? parsed.suggestedFollowUps
        : [],
    };
  });
}
