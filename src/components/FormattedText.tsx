import React from 'react';

interface FormattedTextProps {
  text: string;
  className?: string;
}

function renderInlineSegments(line: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={match.index} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={match.index}
          className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[0.875em] text-indigo-200 border border-slate-700/60"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }

  return parts;
}

export const FormattedText: React.FC<FormattedTextProps> = ({ text, className = '' }) => {
  const safeText = typeof text === 'string' ? text : String(text ?? '');
  const blocks = safeText
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className={`space-y-3 text-[15px] leading-relaxed text-slate-300 ${className}`}>
      {blocks.map((block, bIdx) => {
        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);

        // Check if block is a list (bulleted or numbered)
        const isBulleted = lines.every((l) => /^[-*•]\s+/.test(l));
        const isNumbered = lines.every((l) => /^\d+[.)]\s+/.test(l));

        if (isBulleted) {
          return (
            <ul key={bIdx} className="space-y-2 pl-4">
              {lines.map((line, lIdx) => (
                <li key={lIdx} className="relative pl-3 text-slate-300">
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2.5 h-1.5 w-1.5 rounded-full bg-indigo-400"
                  />
                  <span>{renderInlineSegments(line.replace(/^[-*•]\s+/, ''))}</span>
                </li>
              ))}
            </ul>
          );
        }

        if (isNumbered) {
          return (
            <ol key={bIdx} className="space-y-2">
              {lines.map((line, lIdx) => {
                const match = line.match(/^(\d+)[.)]\s+(.*)$/);
                const num = match ? match[1] : String(lIdx + 1);
                const content = match ? match[2] : line;
                return (
                  <li key={lIdx} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-500/15 font-mono text-xs font-semibold text-indigo-300 tabular-nums border border-indigo-500/25">
                      {num}
                    </span>
                    <span className="pt-0.5 text-slate-300">{renderInlineSegments(content)}</span>
                  </li>
                );
              })}
            </ol>
          );
        }

        // Heading check
        if (lines.length === 1 && /^#{1,3}\s+/.test(lines[0])) {
          const headingText = lines[0].replace(/^#{1,3}\s+/, '');
          return (
            <h4 key={bIdx} className="font-display text-base font-semibold text-white pt-1">
              {renderInlineSegments(headingText)}
            </h4>
          );
        }

        return (
          <p key={bIdx} className="text-slate-300 whitespace-pre-line">
            {lines.map((line, lIdx) => (
              <React.Fragment key={lIdx}>
                {lIdx > 0 && <br />}
                {renderInlineSegments(line)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
};
