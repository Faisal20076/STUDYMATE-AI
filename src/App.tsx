import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ConceptExplainerView } from './components/ConceptExplainerView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { NotesSummarizerView } from './components/NotesSummarizerView';
import { QuizGeneratorView } from './components/QuizGeneratorView';
import { StudyChatView } from './components/StudyChatView';
import { StudyPlannerView } from './components/StudyPlannerView';
import { useStudyWorkspace } from './hooks/useStudyWorkspace';
import type { WorkspaceTab } from './types/study';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [pendingQuizTopic, setPendingQuizTopic] = useState('');
  const [pendingExplainTopic, setPendingExplainTopic] = useState('');

  const workspace = useStudyWorkspace();

  useEffect(() => {
    const preventFileNavigation = (event: DragEvent) => {
      event.preventDefault();
    };
    window.addEventListener('dragover', preventFileNavigation);
    window.addEventListener('drop', preventFileNavigation);
    return () => {
      window.removeEventListener('dragover', preventFileNavigation);
      window.removeEventListener('drop', preventFileNavigation);
    };
  }, []);

  const handleLaunchQuiz = (topicOrNotes: string) => {
    setPendingQuizTopic(topicOrNotes);
    setActiveTab('quiz');
  };

  const handleLaunchExplain = (topic: string) => {
    setPendingExplainTopic(topic);
    setActiveTab('explainer');
  };

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      studySessionCount={workspace.activities.length}
      planProgressPercent={workspace.metrics.planProgressPercent}
      hasActivePlan={Boolean(workspace.activePlan)}
    >
      <ErrorBoundary key={activeTab} fallbackTitle="Unable to render this study tool">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
          {activeTab === 'dashboard' && (
            <DashboardView
              onNavigate={setActiveTab}
              onQuickExplainTopic={handleLaunchExplain}
              activities={workspace.activities}
              quizHistory={workspace.quizHistory}
              activePlan={workspace.activePlan}
              metrics={workspace.metrics}
            />
          )}

          {activeTab === 'summarizer' && (
            <NotesSummarizerView
              notesDraft={workspace.notesDraft}
              onUpdateNotesDraft={workspace.updateNotesDraft}
              latestSummary={workspace.latestSummary}
              onSaveSummary={workspace.saveSummary}
              onCreateQuizFromNotes={handleLaunchQuiz}
              onExplainConcept={handleLaunchExplain}
            />
          )}

          {activeTab === 'quiz' && (
            <QuizGeneratorView
              initialTopicOrNotes={pendingQuizTopic}
              onClearInitialTopic={() => setPendingQuizTopic('')}
              onSaveQuizResult={workspace.saveQuizResult}
            />
          )}

          {activeTab === 'explainer' && (
            <ConceptExplainerView
              initialTopic={pendingExplainTopic}
              onClearInitialTopic={() => setPendingExplainTopic('')}
              latestConcept={workspace.latestConcept}
              onSaveConcept={workspace.saveConcept}
              onQuizTopic={handleLaunchQuiz}
            />
          )}

          {activeTab === 'planner' && (
            <StudyPlannerView
              activePlan={workspace.activePlan}
              completedSessionIds={workspace.completedSessionIds}
              onSavePlan={workspace.saveStudyPlan}
              onToggleSession={workspace.togglePlanSession}
            />
          )}

          {activeTab === 'chat' && (
            <StudyChatView
              messages={workspace.chatMessages}
              setMessages={workspace.setChatMessages}
              onClearChat={workspace.clearChat}
            />
          )}
          </motion.div>
        </AnimatePresence>
      </ErrorBoundary>
    </Layout>
  );
}
