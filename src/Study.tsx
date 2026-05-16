import React, { useState, useEffect, useMemo } from 'react';
import { Brain, ArrowLeft, RefreshCw, Send, CheckCircle2, ChevronRight, X, PlusCircle, AlertCircle, Menu } from 'lucide-react';
import { Flashcard, ReviewGrade, calculateNextReview, getItemsToReview } from './spacedRepetitionLogic';
import { Language, useTranslation } from './translations';
import { fetchWithRetry } from './utils/api';
import { logger } from './utils/logger';
import { toast } from 'sonner';
import Markdown from 'react-markdown';
import { useFirebaseDatabase } from './hooks/useFirebaseDatabase';
import { motion, AnimatePresence } from 'motion/react';

interface StudyProps {
  language: Language;
  onClose: () => void;
  onOpenSidebar: () => void;
}

export default function Study({ language, onClose, onOpenSidebar }: StudyProps) {
  const t = useTranslation(language);
  const firebaseDb = useFirebaseDatabase();
  const { user, flashcards: cloudFlashcards, updateFlashcards: cloudUpdateFlashcards } = firebaseDb;

  const [cards, setCards] = useState<Flashcard[]>(() => {
    try {
      const savedCards = localStorage.getItem('cardio_flashcards');
      if (savedCards) return JSON.parse(savedCards);
    } catch (e) {
      logger.error("Failed to parse flashcards");
    }
    return [];
  });

  const [subjectInput, setSubjectInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [currentReviewIndex, setCurrentReviewIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);

  // Sync logic
  const syncPref = (localStorage.getItem('echo_sync_pref') || 'both') as 'local' | 'cloud' | 'both';

  useEffect(() => {
    if (user && (syncPref === 'cloud' || syncPref === 'both')) {
      if (cloudFlashcards && cloudFlashcards.length > 0) {
        setCards(cloudFlashcards);
        localStorage.setItem('cardio_flashcards', JSON.stringify(cloudFlashcards));
      }
    }
  }, [user, cloudFlashcards, syncPref]);
  const effectiveCards = user && syncPref !== 'local' ? cloudFlashcards : cards;

  const updateCards = (newCards: Flashcard[]) => {
    if (syncPref === 'local' || syncPref === 'both' || !user) {
      setCards(newCards);
      localStorage.setItem('cardio_flashcards', JSON.stringify(newCards));
    }
    if (user && (syncPref === 'cloud' || syncPref === 'both')) {
      cloudUpdateFlashcards(newCards);
    }
  };

  const cardsToReview = useMemo(() => getItemsToReview(effectiveCards || []), [effectiveCards]);

  const handleGenerateCards = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectInput.trim()) return;

    setIsGenerating(true);
    try {
      const res = await fetchWithRetry('/api/generate-flashcards', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          subject: subjectInput.trim(),
          language,
          count: 5
        }),
      });

      if (!res.ok) throw new Error("Failed to generate");
      
      const newCardsData = await res.json();
      const newCards: Flashcard[] = newCardsData.map((c: any) => ({
        id: crypto.randomUUID(),
        front: c.front,
        back: c.back,
        subject: subjectInput.trim(),
        interval: 0,
        repetition: 0,
        easeFactor: 2.5,
        nextReviewDate: Date.now() - 1000, // Ready to review immediately
      }));

      updateCards([...(effectiveCards || []), ...newCards]);
      setSubjectInput('');
    } catch (error: any) {
      logger.error('Generate flashcards error:', error);
      toast.error(error.message || t('errorGeneratingResource') || 'Error generating cards. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStartReview = () => {
    if (cardsToReview.length > 0) {
      setReviewMode(true);
      setCurrentReviewIndex(0);
      setShowAnswer(false);
    }
  };

  const handleGrade = (grade: ReviewGrade) => {
    const currentCard = cardsToReview[currentReviewIndex];
    if (!currentCard) return;

    const updatedCard = calculateNextReview(currentCard, grade);
    
    updateCards((effectiveCards || []).map(c => c.id === updatedCard.id ? updatedCard : c));
    
    // Move to next card or exit review mode
    if (currentReviewIndex + 1 < cardsToReview.length) {
      setCurrentReviewIndex(prev => prev + 1);
      setShowAnswer(false);
    } else {
      setReviewMode(false);
      setShowAnswer(false);
    }
  };

  const subjects = useMemo(() => {
    return Array.from(new Set((effectiveCards || []).map(c => c.subject)));
  }, [effectiveCards]);

  if (reviewMode && cardsToReview.length > 0) {
    const currentCard = cardsToReview[currentReviewIndex];
    if (!currentCard) return null;

    return (
      <div className="fixed inset-0 z-50 bg-transparent overflow-y-auto">
        <div className="min-h-full flex flex-col items-center p-4 sm:p-6 pb-24 pt-20">
          <button 
            onClick={() => { setReviewMode(false); setShowAnswer(false); }}
            className="fixed top-4 left-4 sm:top-6 sm:left-6 z-[60] p-2 text-text-muted hover:text-text-main bg-surface/80 backdrop-blur rounded-full transition-colors shadow-sm"
          >
            <X className="w-6 h-6" />
          </button>
          
          <div className="w-full max-w-2xl bg-surface p-5 sm:p-8 rounded-2xl shadow-sm border border-border my-auto">
          <div className="flex justify-between text-sm text-text-muted mb-6 font-medium">
            <span className="uppercase tracking-wider">Reviewing: {currentCard.subject}</span>
            <span>Card {currentReviewIndex + 1} of {cardsToReview.length}</span>
          </div>
          
          <div className="mb-8 min-h-[120px] flex items-center justify-center text-center">
            <h2 className="text-2xl font-bold text-text-main leading-relaxed">
              <Markdown>{currentCard.front}</Markdown>
            </h2>
          </div>
          
          {showAnswer ? (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="w-full h-px bg-page my-8"></div>
              <div className="prose prose-slate max-w-none text-text-main text-opacity-90">
                <Markdown>{currentCard.back}</Markdown>
              </div>
              
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mt-8 sm:mt-10">
                <button 
                  onClick={() => handleGrade(1)}
                  className="py-3 px-2 sm:px-4 rounded-xl font-bold bg-danger-bg text-danger-fg hover:bg-danger-bg transition-colors text-sm sm:text-base"
                >
                  Again (1m)
                </button>
                <button 
                  onClick={() => handleGrade(2)}
                  className="py-3 px-2 sm:px-4 rounded-xl font-bold bg-orange-50 text-orange-600 hover:bg-orange-100 transition-colors text-sm sm:text-base"
                >
                  Hard
                </button>
                <button 
                  onClick={() => handleGrade(3)}
                  className="py-3 px-2 sm:px-4 rounded-xl font-bold bg-green-50 text-green-600 hover:bg-green-100 transition-colors text-sm sm:text-base"
                >
                  Good
                </button>
                <button 
                  onClick={() => handleGrade(4)}
                  className="py-3 px-2 sm:px-4 rounded-xl font-bold bg-primary/10 text-primary hover:bg-blue-100 transition-colors text-sm sm:text-base"
                >
                  Easy
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-8 flex justify-center">
              <button
                onClick={() => setShowAnswer(true)}
                className="py-3 px-8 bg-primary text-primary-fg font-bold rounded-xl shadow-sm hover:bg-primary-hover transition-colors flex items-center gap-2"
              >
                <span>Show Answer</span>
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-50 bg-transparent flex flex-col overflow-y-auto">
      <div className="sticky top-0 z-10 bg-surface/80 backdrop-blur-md border-b border-border px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={onOpenSidebar} className="p-2 text-text-muted hover:bg-page rounded-lg lg:hidden">
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-primary">
            <Brain className="w-6 h-6" />
            <h2 className="text-xl font-bold text-text-main">Spaced Repetition</h2>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto w-full p-6 md:p-8 grid grid-cols-1 md:grid-cols-3 gap-8">
        
        {/* Left column: Study Status & Create */}
        <div className="md:col-span-1 space-y-6">
          <div className="card p-6">
            <h3 className="text-lg font-bold text-text-main mb-2">Study Status</h3>
            <div className="flex items-center justify-between mb-6">
              <p className="text-sm text-text-muted">Cards due today:</p>
              <span className="inline-flex items-center justify-center px-3 py-1 bg-blue-100 text-primary-hover rounded-full font-bold text-lg">
                {cardsToReview.length}
              </span>
            </div>
            
            <button
              onClick={handleStartReview}
              disabled={cardsToReview.length === 0}
              className={`w-full py-3 px-4 rounded-xl font-bold shadow-sm transition-all flex items-center justify-center gap-2 ${cardsToReview.length > 0 ? 'bg-primary text-primary-fg hover:bg-primary-hover' : 'bg-page text-text-muted text-opacity-70 cursor-not-allowed'}`}
            >
              <Brain className="w-5 h-5" />
              <span>{cardsToReview.length > 0 ? 'Review Now' : 'All caught up!'}</span>
            </button>
          </div>

          <div className="card p-6">
            <h3 className="text-lg font-bold text-text-main mb-4">Add flashcards</h3>
            <p className="text-sm text-text-muted mb-4">
              Enter a subject (e.g. "Aortic Stenosis", "Heart Failure Meds") and the AI will generate high-yield cards.
            </p>
            <div className="flex flex-wrap gap-2 mb-4">
              {['Heart Failure', 'Valvular Disease', 'Arrhythmias', 'ECG Basics', 'Cardiomyopathy', 'Coronary Artery Disease'].map(preset => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSubjectInput(preset)}
                  className="px-3 py-1 bg-page hover:bg-primary/10 hover:text-primary text-text-muted text-opacity-90 text-xs font-semibold rounded-full transition-colors border border-border"
                >
                  {preset}
                </button>
              ))}
            </div>
            <form onSubmit={handleGenerateCards} className="flex gap-2">
              <input
                type="text"
                value={subjectInput}
                onChange={(e) => setSubjectInput(e.target.value)}
                placeholder="Topic..."
                className="flex-1 px-4 py-2 bg-transparent border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface transition-colors text-sm"
                disabled={isGenerating}
              />
              <button
                type="submit"
                disabled={isGenerating || !subjectInput.trim()}
                className="p-2 bg-primary text-primary-fg rounded-xl shadow-sm hover:bg-primary-hover transition-colors disabled:opacity-50 flex items-center justify-center"
              >
                {isGenerating ? <RefreshCw className="w-5 h-5 animate-spin" /> : <PlusCircle className="w-5 h-5" />}
              </button>
            </form>
          </div>
        </div>

        {/* Right column: Deck list */}
        <div className="md:col-span-2">
          <h3 className="text-xl font-bold text-text-main mb-6 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-success" />
            <span>Your Decks</span>
          </h3>
          
          {subjects.length === 0 ? (
            <div className="bg-surface p-10 rounded-2xl border border-border border-dashed flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 bg-page text-text-muted text-opacity-70 rounded-full flex items-center justify-center mb-4">
                <AlertCircle className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-bold text-text-main mb-2">No flashcards yet</h4>
              <p className="text-text-muted max-w-sm">
                Generate your first set of flashcards using the topic generator to start studying.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {subjects.map(subject => {
                const subjectCards = (effectiveCards || []).filter(c => c.subject === subject);
                const dueCards = cardsToReview.filter(c => c.subject === subject);
                
                return (
                  <motion.div key={subject} whileHover={{ y: -4, boxShadow: "0 10px 30px rgba(0,0,0,0.1)" }} className="card p-5 hover:border-blue-300 transition-colors group">
                    <h4 className="font-bold text-text-main mb-1">{subject}</h4>
                    <div className="flex items-center gap-4 text-sm text-text-muted mt-4">
                      <span>{subjectCards.length} total cards</span>
                      {dueCards.length > 0 && (
                         <span className="font-semibold text-primary flex items-center gap-1">
                           <span className="w-2 h-2 rounded-full bg-primary"></span>
                           {dueCards.length} due
                         </span>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
