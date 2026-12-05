import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  ApiServiceError,
  chatWithTutor,
  explainConcept,
  generateQuiz,
  generateStudyPlan,
  gradeShortAnswer,
  summarizeNotes,
} from './server/geminiService.ts';
import { extractTextFromUploadedFile, warmPdfRuntime } from './server/fileExtractor.ts';
import type {
  ChatTurn,
  ExplanationMode,
  QuizDifficulty,
  QuizQuestionType,
  StudyPlanDifficulty,
  SummaryMode,
} from './server/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled promise rejection:', reason);
});

app.use(express.json({ limit: '5mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB limit
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedMime =
      file.mimetype === 'text/plain' ||
      file.mimetype === 'text/markdown' ||
      file.mimetype === 'application/pdf';
    const allowedExt = ext === '.txt' || ext === '.md' || ext === '.pdf';

    if (allowedMime || allowedExt) {
      cb(null, true);
    } else {
      cb(new ApiServiceError('Only .txt and .pdf files are supported.', 400));
    }
  },
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'studymate-ai',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  });
});

app.post('/api/extract-text', upload.single('file'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.file) {
      throw new ApiServiceError('Please select a .txt or .pdf file to upload.', 400);
    }
    const result = await extractTextFromUploadedFile(req.file);
    // Release uploaded buffer reference promptly for GC on large PDFs
    req.file.buffer = Buffer.alloc(0);
    res.json(result);
  } catch (error) {
    if (req.file) {
      req.file.buffer = Buffer.alloc(0);
    }
    next(error);
  }
});

app.post('/api/summarize', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { text, mode, title } = req.body ?? {};
    if (typeof text !== 'string' || text.trim().length < 10) {
      throw new ApiServiceError('Please provide at least 10 characters of text to summarize.', 400);
    }

    const validModes: SummaryMode[] = ['concise', 'detailed', 'bullets'];
    const selectedMode: SummaryMode = validModes.includes(mode) ? mode : 'concise';
    const cleanTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : undefined;

    const result = await summarizeNotes({
      text: text.trim(),
      mode: selectedMode,
      title: cleanTitle,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post('/api/quiz', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { topicOrNotes, questionType, difficulty, count } = req.body ?? {};
    if (typeof topicOrNotes !== 'string' || topicOrNotes.trim().length < 3) {
      throw new ApiServiceError('Please enter a topic or paste study notes to generate a quiz.', 400);
    }

    const validTypes: QuizQuestionType[] = ['mcq', 'true_false', 'short_answer', 'mixed'];
    const validDifficulties: QuizDifficulty[] = ['beginner', 'intermediate', 'advanced'];
    const selectedType: QuizQuestionType = validTypes.includes(questionType) ? questionType : 'mcq';
    const selectedDifficulty: QuizDifficulty = validDifficulties.includes(difficulty)
      ? difficulty
      : 'intermediate';

    const numericCount = Number(count);
    const clampedCount = Number.isFinite(numericCount)
      ? Math.min(15, Math.max(1, Math.round(numericCount)))
      : 5;

    const result = await generateQuiz({
      topicOrNotes: topicOrNotes.trim(),
      questionType: selectedType,
      difficulty: selectedDifficulty,
      count: clampedCount,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post('/api/quiz/grade', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { question, correctAnswer, userAnswer } = req.body ?? {};
    if (typeof question !== 'string' || typeof correctAnswer !== 'string' || typeof userAnswer !== 'string') {
      throw new ApiServiceError('Invalid grading payload.', 400);
    }
    const result = await gradeShortAnswer({ question, correctAnswer, userAnswer });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post('/api/explain', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { topic, mode, context } = req.body ?? {};
    if (typeof topic !== 'string' || topic.trim().length < 2) {
      throw new ApiServiceError('Please enter an academic topic or concept to explain.', 400);
    }

    const validModes: ExplanationMode[] = ['beginner', 'advanced'];
    const selectedMode: ExplanationMode = validModes.includes(mode) ? mode : 'beginner';
    const cleanContext =
      typeof context === 'string' && context.trim() ? context.trim().slice(0, 300) : undefined;

    const result = await explainConcept({
      topic: topic.trim(),
      mode: selectedMode,
      context: cleanContext,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post('/api/study-plan', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { subjects, topics, examDate, dailyHours, difficulty } = req.body ?? {};

    const cleanSubjects = Array.isArray(subjects)
      ? subjects.map((s) => String(s).trim()).filter(Boolean).slice(0, 10)
      : [];

    if (cleanSubjects.length === 0) {
      throw new ApiServiceError('Please provide at least one subject for your study plan.', 400);
    }
    if (typeof topics !== 'string' || topics.trim().length < 3) {
      throw new ApiServiceError('Please specify the key topics or chapters you need to cover.', 400);
    }
    if (typeof examDate !== 'string' || Number.isNaN(Date.parse(examDate))) {
      throw new ApiServiceError('Please provide a valid examination date.', 400);
    }

    const numericHours = Number(dailyHours);
    const clampedHours = Number.isFinite(numericHours)
      ? Math.min(12, Math.max(1, numericHours))
      : 3;

    const validDifficulties: StudyPlanDifficulty[] = ['light', 'moderate', 'intensive'];
    const selectedDifficulty: StudyPlanDifficulty = validDifficulties.includes(difficulty)
      ? difficulty
      : 'moderate';

    const currentDate = new Date().toISOString().split('T')[0];

    const result = await generateStudyPlan({
      subjects: cleanSubjects,
      topics: topics.trim(),
      examDate,
      dailyHours: clampedHours,
      difficulty: selectedDifficulty,
      currentDate,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

app.post('/api/chat', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { history, message } = req.body ?? {};
    if (typeof message !== 'string' || message.trim().length < 1) {
      throw new ApiServiceError('Please enter a question or message.', 400);
    }

    const safeHistory: ChatTurn[] = Array.isArray(history)
      ? history
          .filter(
            (item): item is ChatTurn =>
              Boolean(item) &&
              (item.role === 'user' || item.role === 'model') &&
              typeof item.text === 'string' &&
              item.text.trim().length > 0
          )
          .slice(-20)
      : [];

    const result = await chatWithTutor({
      history: safeHistory,
      message: message.trim(),
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// Express JSON error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({ error: 'File size exceeds the 25 MB limit.' });
      return;
    }
    res.status(400).json({ error: err.message });
    return;
  }

  if (err instanceof ApiServiceError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
    res.status(413).json({ error: 'The submitted text payload is too large. Please summarize a smaller section.' });
    return;
  }

  const message = err instanceof Error ? err.message : 'Internal server error.';
  res.status(500).json({ error: message });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`STUDYMATE AI server listening on http://localhost:${PORT}`);
    // Pre-warm PDF.js runtime in the background so first PDF upload is immediate
    void warmPdfRuntime();
  });
}

startServer();
