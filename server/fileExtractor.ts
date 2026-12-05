import { getDocumentProxy, getResolvedPDFJS } from 'unpdf';
import { ApiServiceError, extractPdfTextWithGemini } from './geminiService.ts';

export interface ExtractedFileResult {
  fileName: string;
  fileType: 'txt' | 'pdf';
  extractedText: string;
  characterCount: number;
  pageCount?: number;
  extractionMethod: 'text-parser' | 'gemini-ocr';
}

const MAX_GEMINI_OCR_PDF_BYTES = 10 * 1024 * 1024; // 10 MB cap for inline base64 OCR fallback

let pdfWarmupPromise: Promise<void> | null = null;
let extractionQueue: Promise<void> = Promise.resolve();

export function warmPdfRuntime(): Promise<void> {
  if (!pdfWarmupPromise) {
    pdfWarmupPromise = getResolvedPDFJS()
      .then(() => undefined)
      .catch((err) => {
        // Allow retry on subsequent calls if initial load ever fails
        pdfWarmupPromise = null;
        console.warn('[FileExtractor] PDF.js warmup deferred:', err);
      });
  }
  return pdfWarmupPromise;
}

function runSerializedPdfExtraction<T>(task: () => Promise<T>): Promise<T> {
  const next = extractionQueue.then(task, task);
  extractionQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function normalizeMergedPageTexts(texts: string[]): string {
  return texts
    .join('\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractPdfTextSafely(buffer: Buffer): Promise<{
  text: string;
  totalPages: number;
  errorName?: string;
}> {
  await warmPdfRuntime();

  // Zero-copy Uint8Array view over Node Buffer
  const dataView = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let doc: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;

  try {
    doc = await getDocumentProxy(dataView, {
      verbosity: 0,
      disableAutoFetch: true,
      disableStream: true,
    });

    const totalPages = doc.numPages;
    const pageTexts: string[] = [];

    for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
      const page = await doc.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        const pageStr = content.items
          .map((item) =>
            'str' in item && typeof item.str === 'string'
              ? item.str + (item.hasEOL ? '\n' : '')
              : ''
          )
          .join('');
        pageTexts.push(pageStr);
      } finally {
        page.cleanup();
      }
    }

    return {
      text: normalizeMergedPageTexts(pageTexts),
      totalPages,
    };
  } catch (err) {
    const errorName =
      err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : undefined;
    if (errorName === 'PasswordException') {
      throw new ApiServiceError(
        'This PDF is password-protected. Please unlock or export an unprotected copy before uploading.',
        422
      );
    }
    if (errorName === 'InvalidPDFException') {
      throw new ApiServiceError(
        'The uploaded file does not appear to be a valid or readable PDF document.',
        422
      );
    }
    console.warn('[FileExtractor] Direct PDF text extraction fallback:', err);
    return {
      text: '',
      totalPages: 0,
      errorName,
    };
  } finally {
    if (doc) {
      const cleanableDoc = doc as typeof doc & { destroy?: () => Promise<void> };
      try {
        await cleanableDoc.loadingTask?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      try {
        await cleanableDoc.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      doc = null;
    }
  }
}

export async function extractTextFromUploadedFile(file: {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}): Promise<ExtractedFileResult> {
  const lowerName = file.originalname.toLowerCase();
  const isTxt =
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.md') ||
    file.mimetype === 'text/plain' ||
    file.mimetype === 'text/markdown';
  const isPdf = lowerName.endsWith('.pdf') || file.mimetype === 'application/pdf';

  if (!isTxt && !isPdf) {
    throw new ApiServiceError('Unsupported file format. Please upload a .txt or .pdf file.', 400);
  }

  if (!file.buffer || file.buffer.length === 0) {
    throw new ApiServiceError('The uploaded file is empty.', 400);
  }

  if (isTxt) {
    const decoded = file.buffer.toString('utf-8').trim();
    if (!decoded) {
      throw new ApiServiceError('The text file contains no readable content.', 400);
    }
    return {
      fileName: file.originalname,
      fileType: 'txt',
      extractedText: decoded,
      characterCount: decoded.length,
      extractionMethod: 'text-parser',
    };
  }

  // Serialize PDF extraction to prevent concurrent worker initialization races or memory spikes
  const { text: textFromPdfJs, totalPages } = await runSerializedPdfExtraction(() =>
    extractPdfTextSafely(file.buffer)
  );

  if (textFromPdfJs.length >= 25) {
    return {
      fileName: file.originalname,
      fileType: 'pdf',
      extractedText: textFromPdfJs,
      characterCount: textFromPdfJs.length,
      pageCount: totalPages || undefined,
      extractionMethod: 'text-parser',
    };
  }

  if (file.buffer.length > MAX_GEMINI_OCR_PDF_BYTES) {
    throw new ApiServiceError(
      'This large PDF appears to be scanned/image-only and exceeds the 10 MB OCR limit. Please upload a text-selectable PDF or split it into smaller parts.',
      422
    );
  }

  // Scanned or image-based PDF fallback
  const ocrText = await extractPdfTextWithGemini(file.buffer);
  return {
    fileName: file.originalname,
    fileType: 'pdf',
    extractedText: ocrText,
    characterCount: ocrText.length,
    pageCount: totalPages || undefined,
    extractionMethod: 'gemini-ocr',
  };
}
