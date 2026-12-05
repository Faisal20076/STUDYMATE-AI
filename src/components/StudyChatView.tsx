import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  GraduationCap,
  Loader2,
  MessageSquare,
  Send,
  Trash2,
} from 'lucide-react';
import { requestChatReply } from '../services/api';
import type { ChatTurn } from '../types/study';
import { FormattedText } from './FormattedText';

interface StudyChatViewProps {
  messages: ChatTurn[];
  setMessages: (updater: ChatTurn[] | ((prev: ChatTurn[]) => ChatTurn[])) => void;
  onClearChat: () => void;
}

const SUGGESTED_STARTERS = [
  'Explain how derivatives relate to rates of change step by step.',
  'Compare DNA replication and transcription with key enzymes.',
  'Walk me through solving a quadratic equation by completing the square.',
  'What caused the Hyperinflation of 1923 and how was it stabilized?',
];

export const StudyChatView: React.FC<StudyChatViewProps> = ({
  messages,
  setMessages,
  onClearChat,
}) => {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isSending) return;

    setError(null);
    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const historyForApi = messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userTurn]);
    setInput('');
    setIsSending(true);

    try {
      const response = await requestChatReply({
        history: historyForApi,
        message: trimmed,
      });

      const modelTurn: ChatTurn = {
        id: `m-${Date.now()}`,
        role: 'model',
        text: response.reply,
        timestamp: new Date().toISOString(),
        suggestedFollowUps: response.suggestedFollowUps,
      };
      setMessages((prev) => [...prev, modelTurn]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to receive tutor response.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const lastModelMessage = [...messages].reverse().find((m) => m.role === 'model');

  return (
    <div className="flex flex-col gap-5 h-[calc(100vh-8.5rem)] min-h-[540px]">
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="space-y-0.5">
          <h2 className="font-display text-2xl font-bold text-white">AI Study Chat</h2>
          <p className="text-sm text-slate-400">
            Ask academic questions, verify problem steps, and explore follow-ups with full session
            context.
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearChat}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear Chat</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200 shrink-0"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Chat Message History Container */}
      <div className="glass-panel flex-1 rounded-2xl flex flex-col overflow-hidden min-h-0">
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center max-w-xl mx-auto space-y-5 py-8">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500/20 to-blue-500/20 border border-indigo-500/30 text-indigo-300">
                <MessageSquare className="h-6 w-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-white">
                  Ask your AI Tutor anything
                </h3>
                <p className="text-sm text-slate-400">
                  Get step-by-step explanations for math, science, humanities, and coding
                  questions. Choose a starter prompt or type your own below.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 w-full">
                {SUGGESTED_STARTERS.map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => void sendMessage(question)}
                    className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-left text-xs leading-relaxed text-slate-300 transition-colors hover:border-indigo-500/40 hover:bg-slate-800/70 hover:text-white"
                  >
                    {question}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {msg.role === 'model' && (
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white">
                      <GraduationCap className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3.5 ${
                      msg.role === 'user'
                        ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white'
                        : 'border border-slate-800/90 bg-slate-900/75 text-slate-200'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                    ) : (
                      <div className="space-y-2">
                        <FormattedText text={msg.text} />
                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, msg.text)}
                            className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {isSending && (
                <div className="flex items-start gap-3">
                  <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white">
                    <GraduationCap className="h-4 w-4" />
                  </div>
                  <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 px-4 py-3 text-sm text-slate-300 inline-flex items-center gap-2.5">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
                    <span>Thinking through your question...</span>
                  </div>
                </div>
              )}

              {/* Contextual Follow-up Suggestions */}
              {!isSending &&
                lastModelMessage?.suggestedFollowUps &&
                lastModelMessage.suggestedFollowUps.length > 0 && (
                  <div className="pt-2 pl-11 space-y-2">
                    <span className="block text-xs text-slate-400">Suggested follow-ups:</span>
                    <div className="flex flex-wrap gap-2">
                      {lastModelMessage.suggestedFollowUps.map((followUp) => (
                        <button
                          key={followUp}
                          type="button"
                          onClick={() => void sendMessage(followUp)}
                          className="rounded-xl border border-indigo-500/25 bg-indigo-950/30 px-3 py-1.5 text-left text-xs text-indigo-200 transition-colors hover:border-indigo-400/50 hover:bg-indigo-900/40"
                        >
                          {followUp}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              <div ref={bottomRef} />
            </>
          )}
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-800/80 bg-slate-950/60 p-3 sm:p-4 flex items-end gap-3 shrink-0"
        >
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder="Ask an academic question (Shift+Enter for new line)..."
            className="min-h-[44px] max-h-32 flex-1 resize-none rounded-xl border border-slate-700/80 bg-slate-900/80 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={isSending || !input.trim()}
            aria-label="Send message"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-4 text-sm font-semibold text-white transition-all duration-150 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
