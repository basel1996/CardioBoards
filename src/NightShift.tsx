import React, { useState, useEffect, useRef } from 'react';
import { ShieldAlert, ArrowLeft, RefreshCw, Clock, CheckCircle2, XCircle, Zap, Activity , Menu} from 'lucide-react';
import { Language, useTranslation } from './translations';
import { fetchWithRetry } from './utils/api';
import { logger } from './utils/logger';
import { toast } from 'sonner';
import Markdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';

interface NightShiftProps {
  language: Language;
  onClose: () => void;
  onOpenSidebar: () => void;
}

type ModeState = 'intro' | 'loading' | 'playing' | 'evaluating' | 'results' | 'ended';

interface ScenarioState {
  scenario: string;
  userAction: string;
  correct: boolean | null;
  feedback: string;
  bestStep: string;
}

const TOTAL_CASES = 5;
const TIME_LIMIT = 60; // 60 seconds

export default function NightShift({ language, onClose, onOpenSidebar }: NightShiftProps) {
  const t = useTranslation(language);
  const [modeState, setModeState] = useState<ModeState>('intro');
  const [currentCaseIndex, setCurrentCaseIndex] = useState(0);
  const [scenarios, setScenarios] = useState<ScenarioState[]>([]);
  const [timeLeft, setTimeLeft] = useState(TIME_LIMIT);
  const [userAction, setUserAction] = useState('');
  const [score, setScore] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);

  // Timer logic
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (modeState === 'playing' && timeLeft > 0) {
      timer = setInterval(() => {
        setTimeLeft((prev) => prev - 1);
      }, 1000);
    } else if (modeState === 'playing' && timeLeft === 0) {
      handleTimeUp();
    }
    return () => clearInterval(timer);
  }, [modeState, timeLeft]);

  // Focus input when playing
  useEffect(() => {
    if (modeState === 'playing' && inputRef.current) {
      inputRef.current.focus();
    }
  }, [modeState]);

  const fetchNextScenario = async () => {
    setModeState('loading');
    try {
      const res = await fetchWithRetry('/api/generate-nightshift', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      setScenarios((prev) => [
        ...prev,
        {
          scenario: data.scenario,
          userAction: '',
          correct: null,
          feedback: '',
          bestStep: ''
        }
      ]);
      setUserAction('');
      setTimeLeft(TIME_LIMIT);
      setModeState('playing');
    } catch (err: any) {
      logger.error('NightShift generate error:', err);
      let msg = err.message || 'Failed to generate rapid scenario.';
      if (err.status === 429 || msg.toLowerCase().includes('quota')) {
        msg = 'Total AI usage quota reached for today. Please come back in a few hours or tomorrow!';
      }
      toast.error(msg);
      setModeState('ended');
    }
  };

  const startShift = () => {
    setScore(0);
    setCurrentCaseIndex(0);
    setScenarios([]);
    fetchNextScenario();
  };

  const handleTimeUp = async () => {
    evaluateAction("Did not respond in time");
  };

  const submitAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userAction.trim()) return;
    evaluateAction(userAction);
  };

  const evaluateAction = async (action: string) => {
    setModeState('evaluating');
    const currentScenario = scenarios[currentCaseIndex].scenario;
    try {
      const res = await fetchWithRetry('/api/evaluate-nightshift', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenario: currentScenario, userAction: action, language }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      const updatedScenarios = [...scenarios];
      updatedScenarios[currentCaseIndex] = {
        ...updatedScenarios[currentCaseIndex],
        userAction: action,
        correct: data.correct,
        feedback: data.feedback,
        bestStep: data.bestStep
      };
      setScenarios(updatedScenarios);

      if (data.correct) {
        setScore((prev) => prev + 1);
      }

      setModeState('results');
    } catch (err: any) {
      logger.error('NightShift evaluate error:', err);
      toast.error(err.message || 'Failed to evaluate action.');
      setModeState('ended');
    }
  };

  const handleNext = () => {
    if (currentCaseIndex + 1 < TOTAL_CASES) {
      setCurrentCaseIndex((prev) => prev + 1);
      fetchNextScenario();
    } else {
      setModeState('ended');
    }
  };

  return (
    <div className="absolute inset-0 z-50 bg-sidebar overflow-y-auto" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <div className="absolute top-6 left-6 flex items-center gap-4 z-10">
            <button onClick={onOpenSidebar} className="p-2 bg-sidebar border border-sidebar-hover text-text-muted text-opacity-70 hover:text-red-400 hover:border-red-500/50 rounded-xl transition-colors lg:hidden">
              <Menu className="w-5 h-5" />
            </button>
      </div>
      
      <div className="min-h-full flex flex-col items-center justify-center p-4 sm:p-6 w-full">
      <AnimatePresence mode="wait">
      <motion.div 
        key={modeState}
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -20 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-2xl bg-sidebar-hover rounded-2xl shadow-2xl border border-sidebar-hover p-4 sm:p-8 text-primary-fg relative"
      >
        
        {modeState === 'intro' && (
          <div className="text-center space-y-6">
            <div className="w-20 h-20 bg-danger-bg0/20 text-danger rounded-full flex items-center justify-center mx-auto animate-pulse">
              <ShieldAlert className="w-10 h-10" />
            </div>
            <h2 className="text-3xl font-black text-primary-fg uppercase tracking-wider">Night Shift</h2>
            <p className="text-sidebar-text text-lg max-w-lg mx-auto">
              You are the solo attending in the ICU. You will face {TOTAL_CASES} rapid-fire, crashing patient scenarios. 
              You have exactly {TIME_LIMIT} seconds to input the immediate next step. 
              Graded strictly on ACLS/Acute algorithms.
            </p>
            <button
              onClick={startShift}
              className="mt-8 px-8 py-4 bg-red-600 text-primary-fg font-bold rounded-xl shadow-lg hover:bg-red-700 transition flex items-center gap-3 mx-auto"
            >
              <Activity className="w-6 h-6" />
              <span>Start Call</span>
            </button>
          </div>
        )}

        {modeState === 'loading' && (
          <div className="text-center space-y-6 py-12">
            <RefreshCw className="w-12 h-12 text-danger animate-spin mx-auto" />
            <h3 className="text-xl font-bold font-mono text-sidebar-text uppercase tracking-widest">Paging you to ICU...</h3>
          </div>
        )}

        {modeState === 'playing' && scenarios[currentCaseIndex] && (
          <div className="space-y-6 relative">
            <div className="absolute inset-0 bg-red-900/10 pointer-events-none rounded-xl" />
            <div className="flex justify-between items-center bg-sidebar px-4 py-2 rounded-lg border border-red-900/50 relative overflow-hidden">
              {/* Animated heartbeat line background */}
              <div className="absolute inset-0 opacity-20 pointer-events-none">
                <svg width="100%" height="100%" viewBox="0 0 500 50" preserveAspectRatio="none">
                  <polyline
                     points="0,25 50,25 60,10 70,40 80,25 150,25 160,10 170,40 180,25 500,25"
                     fill="none"
                     stroke="#ef4444"
                     strokeWidth="2"
                     className="animate-[dash_2s_linear_infinite]"
                     style={{
                       strokeDasharray: 500,
                       strokeDashoffset: 500
                     }}
                  />
                  <style>
                    {`
                      @keyframes dash {
                        to {
                          stroke-dashoffset: 0;
                        }
                      }
                    `}
                  </style>
                </svg>
              </div>
              <div className="flex items-center gap-2 relative z-10">
                <Activity className="w-5 h-5 text-danger animate-pulse" />
                <span className="font-bold uppercase tracking-wider text-sidebar-text text-sm">Bed {currentCaseIndex + 1} - Code Blue</span>
              </div>
              <div className={`flex items-center gap-2 font-mono text-xl font-bold relative z-10 ${timeLeft <= 10 ? 'text-danger animate-[bounce_1s_infinite]' : 'text-slate-100'}`}>
                <Clock className="w-5 h-5" />
                <span>00:{timeLeft.toString().padStart(2, '0')}</span>
              </div>
            </div>

            <div className="bg-slate-700/50 p-6 rounded-xl border border-red-500/30 relative">
              <div className="absolute -left-1 -top-1 w-3 h-3 bg-danger-bg0 rounded-full animate-ping" />
              <p className="text-xl leading-relaxed text-slate-100 font-medium">
                {scenarios[currentCaseIndex].scenario}
              </p>
            </div>

            <form onSubmit={submitAction} className="pt-4 relative z-10">
              <label className="block text-sm font-bold text-red-400 uppercase tracking-wider mb-2 animate-pulse">STAT Action Required</label>
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={userAction}
                  onChange={(e) => setUserAction(e.target.value)}
                  placeholder="e.g. Defibrillate at 200J..."
                  className="flex-1 bg-sidebar border-2 border-red-900 rounded-xl px-4 py-3 text-primary-fg focus:outline-none focus:border-red-500 transition-colors placeholder:text-text-muted text-opacity-90"
                  autoFocus
                  autoComplete="off"
                />
                <button
                  type="submit"
                  className="px-6 py-3 bg-red-600 text-primary-fg font-bold rounded-xl hover:bg-red-700 transition shadow-[0_0_15px_rgba(220,38,38,0.5)] flex items-center justify-center hover:scale-105"
                >
                  <Zap className="w-5 h-5" />
                </button>
              </div>
            </form>
          </div>
        )}

        {modeState === 'evaluating' && (
          <div className="text-center space-y-6 py-12">
            <Activity className="w-12 h-12 text-primary animate-bounce mx-auto" />
            <h3 className="text-xl font-bold font-mono text-sidebar-text uppercase tracking-widest">Attending Reviewing...</h3>
          </div>
        )}

        {modeState === 'results' && scenarios[currentCaseIndex] && (
          <div className="space-y-6 animate-in zoom-in-95 duration-300">
            <div className="flex flex-col items-center text-center space-y-4">
              {scenarios[currentCaseIndex].correct ? (
                <div className="w-20 h-20 bg-emerald-500/20 text-success rounded-full flex items-center justify-center">
                  <CheckCircle2 className="w-12 h-12" />
                </div>
              ) : (
                <div className="w-20 h-20 bg-danger-bg0/20 text-danger rounded-full flex items-center justify-center">
                  <XCircle className="w-12 h-12" />
                </div>
              )}
              <h3 className={`text-2xl font-black uppercase tracking-wider ${scenarios[currentCaseIndex].correct ? 'text-success text-opacity-80' : 'text-red-400'}`}>
                {scenarios[currentCaseIndex].correct ? 'Correct Action' : 'Fatal Error'}
              </h3>
            </div>

            <div className="bg-sidebar p-6 rounded-xl border border-sidebar-hover space-y-4">
              <div>
                <p className="text-sm font-bold text-text-muted uppercase tracking-wider mb-1">Your Action</p>
                <p className="text-sidebar-text line-through decoration-red-500">{scenarios[currentCaseIndex].userAction || "No action taken"}</p>
              </div>
              <div className="h-px bg-sidebar-hover w-full" />
              <div>
                <p className="text-sm font-bold text-success uppercase tracking-wider mb-1">Best Step</p>
                <p className="text-success text-opacity-80 font-medium">{scenarios[currentCaseIndex].bestStep}</p>
              </div>
              <div className="h-px bg-sidebar-hover w-full" />
              <div>
                <p className="text-sm font-bold text-text-muted uppercase tracking-wider mb-1">Feedback</p>
                <p className="text-sidebar-text italic">" {scenarios[currentCaseIndex].feedback} "</p>
              </div>
            </div>

            <button
              onClick={handleNext}
              className="w-full py-4 bg-primary text-primary-fg font-bold rounded-xl hover:bg-primary-hover transition shadow-lg text-lg uppercase tracking-wider"
            >
              {currentCaseIndex + 1 < TOTAL_CASES ? 'Next Patient' : 'End Shift'}
            </button>
          </div>
        )}

        {modeState === 'ended' && (
          <div className="text-center space-y-8 py-8">
            <div className="space-y-2">
              <h2 className="text-3xl font-black text-primary-fg uppercase tracking-wider">Shift Ended</h2>
              <p className="text-text-muted text-opacity-70">Total Score</p>
            </div>
            
            <div className="text-6xl font-black font-mono">
              <span className={score === TOTAL_CASES ? 'text-success' : score > TOTAL_CASES / 2 ? 'text-yellow-500' : 'text-danger'}>
                {score}
              </span>
              <span className="text-text-muted text-opacity-90">/{TOTAL_CASES}</span>
            </div>

            <div className="bg-sidebar p-6 rounded-xl border border-sidebar-hover text-left space-y-4">
              <h3 className="font-bold text-sidebar-text uppercase tracking-wider border-b border-sidebar-hover pb-2">Shift Log</h3>
              <div className="space-y-3 max-h-60 overflow-y-auto pr-2">
                {scenarios.map((s, i) => (
                  <div key={i} className="flex gap-3 text-sm">
                    <div className="shrink-0 mt-0.5">
                      {s.correct ? <CheckCircle2 className="w-4 h-4 text-success" /> : <XCircle className="w-4 h-4 text-danger" />}
                    </div>
                    <div className="text-text-muted text-opacity-70">
                      <span className="text-sidebar-text font-medium mr-2">Case {i+1}:</span> 
                      {s.bestStep}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-4 pt-4">
              <button
                onClick={startShift}
                className="flex-1 py-4 bg-slate-700 text-primary-fg font-bold rounded-xl hover:bg-slate-600 transition shadow-lg flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-5 h-5" />
                <span>Retry Shift</span>
              </button>
              <button
                onClick={onClose}
                className="flex-1 py-4 bg-red-600 text-primary-fg font-bold rounded-xl hover:bg-red-700 transition shadow-lg"
              >
                Exit ICU
              </button>
            </div>
          </div>
        )}
      </motion.div>
      </AnimatePresence>
      </div>
    </div>
  );
}
