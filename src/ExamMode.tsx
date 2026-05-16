import React, { useState, useEffect, useRef } from 'react';
import { X, Play, RefreshCw, AlertCircle, Send, CheckCircle2, Timer, Award, Clock, Menu } from 'lucide-react';
import Markdown from 'react-markdown';
import { Language, useTranslation } from './translations';
import { fetchWithRetry } from './utils/api';
import { logger } from './utils/logger';
import { toast } from 'sonner';
import { useFirebaseDatabase } from './hooks/useFirebaseDatabase';

type ExamState = 'setup' | 'loading' | 'exam' | 'evaluating' | 'review' | 'completed';

interface ExamItem {
  caseText: string;
  subspecialty: string;
  userPlan: string;
  evaluation: string;
  score: number;
}

export default function ExamMode({ language, onClose, onOpenSidebar }: { language: Language, onClose: () => void, onOpenSidebar: () => void }) {
  const t = useTranslation(language);
  const firebaseDb = useFirebaseDatabase();
  const { user, addEvaluation, saveCaseToDb } = firebaseDb;
  const [examState, setExamState] = useState<ExamState>('setup');
  const [numCases, setNumCases] = useState<number>(3);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(5);
  
  const [currentCaseIndex, setCurrentCaseIndex] = useState(0);
  const [cases, setCases] = useState<ExamItem[]>([]);
  
  const [currentCaseText, setCurrentCaseText] = useState('');
  const [currentSubspecialty, setCurrentSubspecialty] = useState('');
  const [caseError, setCaseError] = useState<string | null>(null);
  
  const emptyPlan = { diagnosis: '', workup: '', management: '', disposition: '' };
  const [planData, setPlanData] = useState(emptyPlan);
  
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const formatVignette = (text: string) => {
    return text
      .replace(/(History of Present Illness:)/gi, '\n\n**$1**\n')
      .replace(/(Past Medical History:)/gi, '\n\n**$1**\n')
      .replace(/(Medications:)/gi, '\n\n**$1**\n')
      .replace(/(Allergies:)/gi, '\n\n**$1**\n')
      .replace(/(Physical Examination:)/gi, '\n\n**$1**\n')
      .replace(/(Vitals:)/gi, '\n\n**$1**\n')
      .replace(/(General:)/gi, '\n\n**$1**\n')
      .replace(/(Cardiovascular:)/gi, '\n\n**$1**\n')
      .replace(/(Pulmonary:)/gi, '\n\n**$1**\n')
      .replace(/(Abdomen:)/gi, '\n\n**$1**\n')
      .replace(/(Extremities:)/gi, '\n\n**$1**\n')
      .replace(/(Neurologic:)/gi, '\n\n**$1**\n')
      .replace(/(Laboratory Results:)/gi, '\n\n**$1**\n')
      .replace(/(ECG:)/gi, '\n\n**$1**\n')
      .replace(/(Echocardiogram:)/gi, '\n\n**$1**\n')
      .replace(/(Imaging:)/gi, '\n\n**$1**\n')
      .replace(/(Social History:)/gi, '\n\n**$1**\n')
      .replace(/(Family History:)/gi, '\n\n**$1**\n')
      .replace(/(Review of Systems:)/gi, '\n\n**$1**\n');
  };

  const startExam = () => {
    setCases([]);
    setCurrentCaseIndex(0);
    loadNextCase();
  };

  const loadNextCase = async () => {
    setExamState('loading');
    setCaseError(null);
    setCurrentCaseText('');
    setPlanData(emptyPlan);
    
    // We can randomize subspecialties for the exam
    const specs = ['Coronary Artery Disease', 'Heart Failure', 'Arrhythmias', 'Valvular Disease', 'Preventive Cardiology'];
    const selectedSpec = specs[Math.floor(Math.random() * specs.length)];
    setCurrentSubspecialty(selectedSpec);
    
    try {
      const res = await fetchWithRetry('/api/generate-case', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          subspecialty: selectedSpec, 
          difficulty: 'Attending', // Give a hard difficulty for the exam
          guidelineFocus: '',
          language
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      setCurrentCaseText(data.text);
      setExamState('exam');
      setTimeLeft(timeLimitMinutes * 60);
      startTimer();
    } catch (err) {
      logger.error('Exam generate case error:', err);
      setCaseError('Failed to generate exam case. Please try again.');
      setExamState('loading');
    }
  };

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          evaluateCurrentPlan();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const [testOrderInput, setTestOrderInput] = useState('');
  const [orderingTests, setOrderingTests] = useState(false);

  const handleOrderTests = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testOrderInput.trim() || orderingTests) return;
    setOrderingTests(true);
    try {
      const res = await fetchWithRetry('/api/order-tests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseText: currentCaseText, requestedTests: testOrderInput, language }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      const newContext = currentCaseText + `\n\n### Tests Ordered: ${testOrderInput}\n\n` + data.text;
      setCurrentCaseText(newContext);
      setTestOrderInput('');
    } catch (err) {
      logger.error('Exam order tests error:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to order tests.');
    } finally {
      setOrderingTests(false);
    }
  };

  const handlePlanChange = (field: keyof typeof planData, value: string) => {
    setPlanData(prev => ({ ...prev, [field]: value }));
  };

  const getUserPlanString = () => {
    return `1. Differential Diagnosis:\n${planData.diagnosis}\n\n` +
           `2. Diagnostic Workup:\n${planData.workup}\n\n` +
           `3. Immediate Management:\n${planData.management}\n\n` +
           `4. Disposition/Follow-up:\n${planData.disposition}`;
  };

  const evaluateCurrentPlan = async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setExamState('evaluating');
    
    const userPlan = getUserPlanString();
    
    try {
      const res = await fetchWithRetry('/api/evaluate-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseText: currentCaseText, userPlan, language }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      const newCase: ExamItem = {
        caseText: currentCaseText,
        subspecialty: currentSubspecialty,
        userPlan,
        evaluation: data.text,
        score: data.confidence || 0
      };
      
      if (user) {
        addEvaluation({
          date: new Date().toISOString(),
          subspecialty: currentSubspecialty,
          score: data.confidence || 0
        });
        saveCaseToDb({
          id: Date.now().toString(),
          date: new Date().toISOString(),
          caseText: currentCaseText,
          userPlan,
          evaluation: data.text,
          subspecialty: currentSubspecialty,
          evalConfidence: data.confidence || 0
        });
      }
      
      setCases(prev => [...prev, newCase]);
      setExamState('review');
    } catch (err) {
      logger.error('Exam evaluate plan error:', err);
      // For simplicity on error, just give a zero score and rudimentary eval
      const newCase: ExamItem = {
        caseText: currentCaseText,
        subspecialty: currentSubspecialty,
        userPlan,
        evaluation: 'There was an error evaluating this plan. Score could not be determined.',
        score: 0
      };
      
      if (user) {
        addEvaluation({
          date: new Date().toISOString(),
          subspecialty: currentSubspecialty,
          score: 0
        });
      }

      setCases(prev => [...prev, newCase]);
      setExamState('review');
    }
  };

  const nextCaseOrFinish = () => {
    if (currentCaseIndex + 1 < numCases) {
      setCurrentCaseIndex(prev => prev + 1);
      loadNextCase();
    } else {
      setExamState('completed');
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 bg-transparent flex flex-col overflow-hidden" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <div className="sticky top-0 z-10 bg-surface/80 backdrop-blur-md border-b border-border px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={onOpenSidebar} className="p-2 text-text-muted hover:bg-page rounded-lg lg:hidden">
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center">
              <Timer className="w-6 h-6 text-primary" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-text-main leading-tight">Exam Mode</h2>
              <p className="text-xs font-semibold text-text-muted uppercase tracking-widest">High-Stakes Simulation</p>
            </div>
          </div>
        </div>
        
        {examState === 'exam' && (
          <div className={`flex items-center gap-2 px-4 py-2 rounded-full font-bold font-mono text-lg shadow-sm border ${timeLeft < 60 ? 'bg-danger-bg text-danger-fg border-red-200 animate-pulse' : 'bg-surface text-text-main text-opacity-90 border-border'}`}>
            <Clock className="w-5 h-5" />
            {formatTime(timeLeft)}
          </div>
        )}
      </div>

      <div className="flex-1 flex flex-col w-full max-w-7xl mx-auto p-4 md:p-6 lg:p-8 min-h-0 relative">
        {examState === 'setup' && (
          <div className="flex-1 flex items-center justify-center">
            <div className="card p-8 max-w-md w-full">
              <div className="flex flex-col items-center text-center space-y-4 mb-8">
                <div className="w-16 h-16 bg-indigo-100 text-primary rounded-2xl flex items-center justify-center transform rotate-3">
                  <Award className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-text-main">Exam Simulator</h3>
                  <p className="text-text-muted mt-2">Test your clinical reasoning under time pressure. Cases will be generated back-to-back.</p>
                </div>
              </div>
              
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-text-main text-opacity-90 mb-2">Number of Cases</label>
                  <select 
                    value={numCases} 
                    onChange={e => setNumCases(Number(e.target.value))}
                    className="w-full p-3 bg-transparent border border-border rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-primary outline-none transition-all font-medium text-text-main text-opacity-90"
                  >
                    <option value={1}>1 Case (Quick Test)</option>
                    <option value={3}>3 Cases (Standard)</option>
                    <option value={5}>5 Cases (Comprehensive)</option>
                    <option value={10}>10 Cases (Marathon)</option>
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-bold text-text-main text-opacity-90 mb-2">Time per Case (Minutes)</label>
                  <select 
                    value={timeLimitMinutes} 
                    onChange={e => setTimeLimitMinutes(Number(e.target.value))}
                    className="w-full p-3 bg-transparent border border-border rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-primary outline-none transition-all font-medium text-text-main text-opacity-90"
                  >
                    <option value={3}>3 Minutes (Extremely Hard)</option>
                    <option value={5}>5 Minutes (Hard)</option>
                    <option value={10}>10 Minutes (Standard)</option>
                    <option value={15}>15 Minutes (Relaxed)</option>
                  </select>
                </div>
                
                <button
                  onClick={startExam}
                  className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-primary-fg rounded-xl font-bold shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 transition-all hover:scale-[1.02]"
                >
                  <Play className="w-5 h-5 fill-current" />
                  Start Exam
                </button>
              </div>
            </div>
          </div>
        )}

        {(examState === 'loading' || caseError) && (
          <div className="flex-1 flex flex-col items-center justify-center">
            {caseError ? (
              <div className="text-center space-y-4 max-w-sm">
                <AlertCircle className="w-12 h-12 text-danger mx-auto" />
                <h3 className="text-xl font-bold text-text-main">Generation Failed</h3>
                <p className="text-text-muted">{caseError}</p>
                <button
                  onClick={loadNextCase}
                  className="px-6 py-3 bg-primary/10 text-primary font-bold rounded-xl hover:bg-indigo-100 transition-colors flex items-center justify-center gap-2 mx-auto"
                >
                  <RefreshCw className="w-5 h-5" /> Retry
                </button>
              </div>
            ) : (
              <div className="text-center space-y-6">
                <div className="relative w-24 h-24 mx-auto">
                  <div className="absolute inset-0 border-4 border-primary/20 rounded-full"></div>
                  <div className="absolute inset-0 border-4 border-indigo-600 rounded-full border-t-transparent animate-spin"></div>
                  <div className="absolute inset-0 flex items-center justify-center text-primary font-bold">
                    {currentCaseIndex + 1}/{numCases}
                  </div>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-text-main">Preparing Case {currentCaseIndex + 1}...</h3>
                  <p className="text-text-muted font-medium animate-pulse">Generating a unique clinical scenario</p>
                </div>
              </div>
            )}
          </div>
        )}

        {examState === 'exam' && (
          <div className="flex-1 flex flex-col lg:flex-row gap-6 overflow-y-auto lg:overflow-hidden min-h-0">
            {/* Left: Case */}
            <div className="w-full lg:w-1/2 bg-surface rounded-2xl border border-border shadow-sm flex flex-col shrink-0 lg:h-full overflow-hidden min-h-[50vh] lg:min-h-0">
              <div className="p-4 border-b border-border border-opacity-50 bg-transparent flex items-center justify-between shrink-0">
                <span className="font-bold text-text-main text-opacity-90">Case {currentCaseIndex + 1} of {numCases}</span>
                <span className="inline-block px-2 py-1 bg-primary/10 border border-primary/20 text-primary text-xs font-bold uppercase rounded tracking-wider">
                  {currentSubspecialty}
                </span>
              </div>
              <div className="flex-1 flex flex-col overflow-hidden relative">
                <div className="p-6 markdown-body flex-1 overflow-y-auto">
                  <Markdown>{formatVignette(currentCaseText)}</Markdown>
                </div>
                <div className="p-4 sm:p-6 pb-6 bg-surface border-t border-border shrink-0 z-20 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] w-full">
                  <p className="text-sm font-bold text-text-main text-opacity-90 mb-2">Order Diagnostic Tests</p>
                  <form onSubmit={handleOrderTests} className="flex gap-2">
                    <input
                      type="text"
                      value={testOrderInput}
                      onChange={(e) => setTestOrderInput(e.target.value)}
                      placeholder="e.g. ECG, Troponin, CXR, Echo..."
                      disabled={orderingTests}
                      className="flex-1 bg-transparent border border-border rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-primary disabled:opacity-50"
                      style={{ paddingRight: '2rem' }}
                    />
                    <button
                      type="submit"
                      disabled={!testOrderInput.trim() || orderingTests}
                      className="px-4 py-2 bg-sidebar-hover text-primary-fg rounded-lg text-sm font-bold hover:bg-black disabled:opacity-50 transition-colors flex items-center gap-2 pr-16 lg:pr-4"
                    >
                      {orderingTests ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      <span className="hidden sm:inline">Order</span>
                    </button>
                  </form>
                </div>
              </div>
            </div>

            {/* Right: Plan Entry */}
            <div className="w-full lg:w-1/2 flex flex-col shrink-0 lg:h-full gap-4">
              <div className="card p-4 flex flex-col gap-4 flex-1 lg:overflow-y-auto">
                <h3 className="text-sm font-bold text-text-main uppercase tracking-wide">Management Plan (Required)</h3>
                
                <div className="flex flex-col gap-1.5 flex-1 min-h-[100px]">
                  <label className="text-xs font-bold text-text-muted text-opacity-90">1. Differential Diagnosis</label>
                  <textarea
                    value={planData.diagnosis}
                    onChange={e => handlePlanChange('diagnosis', e.target.value)}
                    placeholder="List potential diagnoses"
                    className="flex-1 p-3 bg-transparent border border-border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-primary transition-all resize-none text-text-main text-opacity-90"
                  />
                </div>
                <div className="flex flex-col gap-1.5 flex-1 min-h-[100px]">
                  <label className="text-xs font-bold text-text-muted text-opacity-90">2. Diagnostic Workup</label>
                  <textarea
                    value={planData.workup}
                    onChange={e => handlePlanChange('workup', e.target.value)}
                    placeholder="Tests, imaging, labs"
                    className="flex-1 p-3 bg-transparent border border-border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-primary transition-all resize-none text-text-main text-opacity-90"
                  />
                </div>
                <div className="flex flex-col gap-1.5 flex-1 min-h-[100px]">
                  <label className="text-xs font-bold text-text-muted text-opacity-90">3. Immediate Management</label>
                  <textarea
                    value={planData.management}
                    onChange={e => handlePlanChange('management', e.target.value)}
                    placeholder="Acute therapies, medications"
                    className="flex-1 p-3 bg-transparent border border-border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-primary transition-all resize-none text-text-main text-opacity-90"
                  />
                </div>
                <div className="flex flex-col gap-1.5 flex-1 min-h-[100px]">
                  <label className="text-xs font-bold text-text-muted text-opacity-90">4. Disposition</label>
                  <textarea
                    value={planData.disposition}
                    onChange={e => handlePlanChange('disposition', e.target.value)}
                    placeholder="Admit, discharge, follow-up"
                    className="flex-1 p-3 bg-transparent border border-border rounded-lg text-sm focus:ring-2 focus:ring-indigo-500/20 focus:border-primary transition-all resize-none text-text-main text-opacity-90"
                  />
                </div>
              </div>
              <button
                onClick={evaluateCurrentPlan}
                className="w-full py-4 bg-indigo-900 hover:bg-black text-primary-fg font-bold rounded-2xl shadow flex items-center justify-center gap-2 transition-colors shrink-0"
              >
                <Send className="w-5 h-5" /> Submit Plan & Evaluate
              </button>
            </div>
          </div>
        )}

        {examState === 'evaluating' && (
          <div className="flex-1 flex flex-col items-center justify-center space-y-6">
            <RefreshCw className="w-12 h-12 text-primary animate-spin" />
            <div className="text-center">
              <h3 className="text-xl font-bold text-text-main">Grading Case {currentCaseIndex + 1}...</h3>
              <p className="text-text-muted mt-2">Evaluating to guidelines</p>
            </div>
          </div>
        )}

        {examState === 'review' && cases[currentCaseIndex] && (
          <div className="flex-1 flex flex-col max-w-4xl mx-auto w-full gap-6">
            <div className="bg-surface p-6 rounded-2xl border border-border shadow-sm">
              <div className="flex items-center justify-between mb-4 pb-4 border-b border-border border-opacity-50">
                <div>
                  <h3 className="font-bold text-text-main text-lg">Case {currentCaseIndex + 1} Results</h3>
                  <p className="text-sm text-text-muted">{cases[currentCaseIndex].subspecialty}</p>
                </div>
                <div className={`px-4 py-2 rounded-xl font-bold flex items-center gap-2 ${cases[currentCaseIndex].score >= 80 ? 'bg-emerald-100 text-emerald-700' : cases[currentCaseIndex].score >= 50 ? 'bg-amber-100 text-amber-700' : 'bg-danger-bg text-danger-fg'}`}>
                  {cases[currentCaseIndex].score >= 80 && <CheckCircle2 className="w-5 h-5 -ml-1" />}
                  Score: {cases[currentCaseIndex].score}%
                </div>
              </div>
              <div className="markdown-body p-4 bg-transparent rounded-xl border border-border text-sm overflow-y-auto max-h-[400px]">
                <Markdown>{cases[currentCaseIndex].evaluation}</Markdown>
              </div>
            </div>
            
            <button
              onClick={nextCaseOrFinish}
              className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-primary-fg rounded-xl font-bold shadow-lg transition-colors flex items-center justify-center gap-2"
            >
              {currentCaseIndex + 1 < numCases ? 'Next Case' : 'View Final Results'}
            </button>
          </div>
        )}

        {examState === 'completed' && (
          <div className="flex-1 flex flex-col max-w-4xl mx-auto w-full space-y-6">
            <div className="bg-sidebar text-primary-fg p-8 rounded-3xl shadow-xl flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-indigo-600/20 to-purple-600/20" />
              <div className="relative z-10 text-center md:text-left">
                <h2 className="text-3xl font-bold mb-2">Exam Completed</h2>
                <p className="text-text-muted text-opacity-70">You completed {numCases} cases in Exam Mode.</p>
              </div>
              <div className="relative z-10 w-32 h-32 rounded-full border-8 border-primary/30 flex items-center justify-center bg-sidebar-hover shrink-0">
                <span className="text-3xl font-black">
                  {Math.round(cases.reduce((sum, c) => sum + c.score, 0) / cases.length)}%
                </span>
                <span className="absolute bottom-2 text-[10px] uppercase font-bold text-text-muted tracking-wider">Avg Score</span>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="font-bold text-lg text-text-main px-1">Case Breakdown</h3>
              {cases.map((c, i) => (
                <div key={i} className="card p-5 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-text-main">Case {i + 1}</span>
                      <span className="px-2 py-0.5 bg-page text-text-muted text-opacity-90 text-[10px] font-bold uppercase rounded">
                        {c.subspecialty}
                      </span>
                    </div>
                    <p className="text-sm text-text-muted line-clamp-2 md:line-clamp-1 max-w-xl">
                      {c.caseText.substring(0, 150)}...
                    </p>
                  </div>
                  <div className={`shrink-0 px-4 py-2 rounded-xl border font-bold text-sm ${c.score >= 80 ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : c.score >= 50 ? 'bg-amber-500/10 border-amber-200 text-amber-700' : 'bg-danger-bg border-red-200 text-danger-fg'}`}>
                    {c.score}% Score
                  </div>
                </div>
              ))}
            </div>
            
            <button
              onClick={() => {
                setCases([]);
                setExamState('setup');
              }}
              className="py-4 bg-surface border border-border hover:bg-transparent text-text-main text-opacity-90 rounded-xl font-bold transition-colors"
            >
              Start New Exam
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
