import React, { useState, useEffect } from 'react';
import { Stethoscope, FileText, Send, RefreshCw, AlertCircle, CheckCircle2, BarChart2, History, X, Settings2, Info, Share2, Copy, Bookmark, BookmarkPlus, Undo2, Redo2, Search, Filter, MessageCircle, Minimize2, Brain, Activity, Menu, Timer } from 'lucide-react';
import Markdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import Dashboard from './Dashboard';
import Study from './Study';
import NightShift from './NightShift';
import ExamMode from './ExamMode';
import Settings from './Settings';
import { ErrorLedgerItem, getItemsToReview, calculateNextReview } from './spacedRepetitionLogic';
import { Language, useTranslation } from './translations';
import { fetchWithRetry } from './utils/api';
import { logger } from './utils/logger';
import { toast } from 'sonner';
import { useFirebaseDatabase } from './hooks/useFirebaseDatabase';
import { getLastModelUsed } from './utils/api';

const ModelIndicator = () => {
  const [model, setModel] = useState(getLastModelUsed() || '');

  useEffect(() => {
    const handleModelChange = (e: any) => {
      setModel(e.detail);
    };
    window.addEventListener('model-changed', handleModelChange as EventListener);
    return () => window.removeEventListener('model-changed', handleModelChange as EventListener);
  }, []);

  if (!model) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[999] bg-surface/50 backdrop-blur-md border border-border/50 text-text-muted font-mono text-[10px] px-2 py-1 rounded shadow-sm opacity-80 hover:opacity-100 transition-opacity pointer-events-none uppercase tracking-widest whitespace-nowrap hidden sm:block">
      {model}
    </div>
  );
};

export interface MetricState {
  casesGenerated: number;
  evaluations: { date: string; subspecialty: string; score: number }[];
  casesCache?: { date: string; text: string; subspecialty: string }[];
  savedCases?: { id: string; date: string; caseText: string; userPlan: string; evaluation: string; subspecialty: string; evalConfidence: number | null }[];
  generatedBySubspecialty?: Record<string, number>;
}

const extractText = (children: React.ReactNode): string => {
  if (typeof children === 'string') return children;
  if (Array.isArray(children)) return children.map(extractText).join('');
  if (React.isValidElement(children) && children.props && (children.props as any).children) {
    return extractText((children.props as any).children);
  }
  return '';
};

const formatVignette = (text: string): string => {
  if (!text) return text;
  // If it already contains markdown headings, assume it's well formatted
  if (text.includes('###') || text.includes('**Past')) return text;
  
  return text
    .replace(/(Past Medical History:)/gi, '\n\n**$1**\n')
    .replace(/(Physical [Ee]xamination:?|On physical examination,)/gi, '\n\n**Physical Examination:**\n')
    .replace(/(Diagnostic Studies:|Studies:|Labs:|Laboratory Findings:|Investigations:)/gi, '\n\n**$1**\n')
    .replace(/(Social History:)/gi, '\n\n**$1**\n')
    .replace(/(Family History:)/gi, '\n\n**$1**\n')
    .replace(/(Review of Systems:)/gi, '\n\n**$1**\n');
};

const VitalsMonitor = ({ data }: { data: {hr: number; bp_sys: number; bp_dia: number; o2sat: number; rr: number; temp: number} | null }) => {
  if (!data) return null;
  return (
    <div className="bg-sidebar text-success text-opacity-80 p-4 rounded-xl border-l-4 border-emerald-500 shadow-xl flex items-center justify-around gap-4 font-mono select-none overflow-hidden shrink-0">
      <div className="flex flex-col items-center">
        <span className="text-[10px] text-success/50 uppercase">HR</span>
        <div className="flex items-baseline gap-1">
          <span className={`text-2xl font-bold transition-all ${data.hr > 100 || data.hr < 50 ? 'text-danger animate-pulse' : ''}`}>{data.hr}</span>
          <span className="text-[10px]">bpm</span>
        </div>
      </div>
      <div className="w-px h-8 bg-surface/10"></div>
      <div className="flex flex-col items-center">
        <span className="text-[10px] text-success/50 uppercase">BP</span>
        <div className="flex items-baseline gap-1">
          <span className={`text-2xl font-bold transition-all ${data.bp_sys > 160 || data.bp_sys < 90 ? 'text-danger' : ''}`}>{data.bp_sys}/{data.bp_dia}</span>
          <span className="text-[10px]">mmHg</span>
        </div>
      </div>
      <div className="w-px h-8 bg-surface/10"></div>
      <div className="flex flex-col items-center">
        <span className="text-[10px] text-success/50 uppercase">SpO2</span>
        <div className="flex items-baseline gap-1">
          <span className={`text-2xl font-bold transition-all ${data.o2sat < 92 ? 'text-danger animate-pulse' : ''}`}>{data.o2sat}</span>
          <span className="text-[10px]">%</span>
        </div>
      </div>
      <div className="w-px h-8 bg-surface/10"></div>
      <div className="flex flex-col items-center">
        <span className="text-[10px] text-success/50 uppercase">RR</span>
        <div className="flex items-baseline gap-1">
          <span className="text-2xl font-bold">{data.rr}</span>
          <span className="text-[10px]">bpm</span>
        </div>
      </div>
    </div>
  );
};

const ImageModal = ({ lastImagePrompt, onClose }: { lastImagePrompt: string | null, onClose: () => void }) => {
  if (!lastImagePrompt) return null;
  const imageUrl = `https://pollinations.ai/p/${encodeURIComponent(lastImagePrompt)}?width=800&height=400&model=flux&seed=${Date.now()}`;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-surface rounded-2xl overflow-hidden max-w-2xl w-full shadow-2xl relative">
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 p-2 bg-black/20 hover:bg-black/40 text-primary-fg rounded-full transition-all z-10"
        >
          <X className="w-6 h-6" />
        </button>
        <div className="aspect-video w-full bg-border relative overflow-hidden group">
          <img 
            src={imageUrl} 
            alt="Diagnostic Imaging"
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
            referrerPolicy="no-referrer"
            onLoad={() => toast.success('Diagnostic media loaded.')}
          />
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
            <div className="bg-black/50 text-primary-fg px-4 py-2 rounded-full text-xs backdrop-blur-md">AI Generated Interpretation Study</div>
          </div>
        </div>
        <div className="p-6">
          <h3 className="font-bold text-text-main mb-2">Visual Interpretation Required</h3>
          <p className="text-sm text-text-muted leading-relaxed italic">
            "The resident must independently interpret the visual findings shown above to formulate an accurate diagnosis and management plan."
          </p>
          <div className="mt-4 flex justify-end">
            <button 
              onClick={onClose}
              className="px-6 py-2 bg-primary text-primary-fg rounded-lg font-bold hover:bg-primary-hover transition-all text-sm"
            >
              Continue to Plan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  const [language, setLanguage] = useState<Language>('en');
  const t = useTranslation(language);
  const [view, setView] = useState<'simulator' | 'dashboard' | 'history' | 'saved' | 'study' | 'nightshift' | 'exam' | 'settings'>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activePlanSection, setActivePlanSection] = useState<'diagnosis' | 'workup' | 'management' | 'disposition'>('diagnosis');
  const [mobileTab, setMobileTab] = useState<'case' | 'plan'>('case');
  const [vitals, setVitals] = useState<{hr: number; bp_sys: number; bp_dia: number; o2sat: number; rr: number; temp: number} | null>(null);
  const [lastImagePrompt, setLastImagePrompt] = useState<string | null>(null);
  const [chatPersona, setChatPersona] = useState<string>('default');
  
  const [historySearch, setHistorySearch] = useState<string>('');
  const [historyDateStart, setHistoryDateStart] = useState<string>('');
  const [historyDateEnd, setHistoryDateEnd] = useState<string>('');
  const [historySubspecialtyFilter, setHistorySubspecialtyFilter] = useState<string>('All');
  const [caseText, setCaseText] = useState<string>('');
  const [caseError, setCaseError] = useState<string | null>(null);
  const [currentSubspecialty, setCurrentSubspecialty] = useState<string>('');
  const [loadingCase, setLoadingCase] = useState<boolean>(false);
  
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
        body: JSON.stringify({ caseText, requestedTests: testOrderInput, language, currentVitals: vitals }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      const newContext = caseText + `\n\n### Tests Ordered: ${testOrderInput}\n\n` + data.text;
      setCaseText(newContext);
      setTestOrderInput('');
      
      if (data.vitals) setVitals(data.vitals);
      if (data.imagePrompt) setLastImagePrompt(data.imagePrompt);
    } catch (err: any) {
      logger.error('Order tests error:', err);
      const isOverloaded = err.status === 503 || err.message?.toLowerCase().includes('busy') || err.message?.toLowerCase().includes('demand');
      const isQuota = err.status === 429 || err.message?.toLowerCase().includes('quota');
      
      let hint = 'Failed to order tests.';
      if (isOverloaded) hint = 'The system is currently overloaded. Please wait a moment and try ordering again.';
      if (isQuota) hint = 'Daily usage quota reached. Please try again tomorrow.';
      
      toast.error(hint, {
        action: isOverloaded ? {
          label: 'Retry',
          onClick: () => handleOrderTests(e)
        } : undefined
      });
    } finally {
      setOrderingTests(false);
    }
  };

  const emptyPlan = { diagnosis: '', workup: '', management: '', disposition: '' };
  const [planData, setPlanData] = useState(emptyPlan);
  const [planHistory, setPlanHistory] = useState([emptyPlan]);
  const [legacyPlan, setLegacyPlan] = useState<string | null>(null);

  const [historyIndex, setHistoryIndex] = useState<number>(0);
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [evaluation, setEvaluation] = useState<string>('');
  const [evalConfidence, setEvalConfidence] = useState<number | null>(null);
  const [loadingEval, setLoadingEval] = useState<boolean>(false);
  const [sharing, setSharing] = useState<boolean>(false);
  const [sharedLinkId, setSharedLinkId] = useState<string | null>(null);
  const [isReadOnlyView, setIsReadOnlyView] = useState<boolean>(false);

  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const [testedConcepts, setTestedConcepts] = useState<string[]>([]);
  const [currentMissedConcepts, setCurrentMissedConcepts] = useState<string[]>([]);
  const [caseConfig, setCaseConfig] = useState({
    subspecialty: 'Any',
    difficulty: 'Senior Resident',
    guidelineFocus: ''
  });

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'model'; parts: { text: string }[] }[]>([{ role: 'model', parts: [{ text: 'Hello! I am your cardiology AI assistant. How can I help you today?' }] }]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);

  const [syncPref, setSyncPref] = useState<'local' | 'cloud' | 'both'>(() => {
    return (localStorage.getItem('echo_sync_pref') as 'local' | 'cloud' | 'both') || 'both';
  });

  const firebaseDb = useFirebaseDatabase();
  const { user, loading: fbLoading, login, logout, saveCaseToDb, deleteSavedCase, syncLocalDataToCloud, syncCloudDataToLocal, metrics: cloudMetrics, errorLedger: cloudErrorLedger } = firebaseDb;

  useEffect(() => {
    localStorage.setItem('echo_sync_pref', syncPref);
    if (user && (syncPref === 'cloud' || syncPref === 'both')) {
      syncLocalDataToCloud(user);
    }
  }, [syncPref]); // only trigger on syncPref change to avoid constant page reload syncing

  useEffect(() => {
    // If sync preferences allow, auto-update the local storage and state when cloud data comes in
    if (user && (syncPref === 'cloud' || syncPref === 'both')) {
      if (cloudMetrics && Object.keys(cloudMetrics).length > 0) {
        setLocalMetrics(cloudMetrics);
        localStorage.setItem('cardioMetrics', JSON.stringify(cloudMetrics));
      }
      if (cloudErrorLedger) {
        setLocalErrorLedger(cloudErrorLedger);
        localStorage.setItem('cardio_error_ledger', JSON.stringify(cloudErrorLedger));
      }
    }
  }, [user, cloudMetrics, cloudErrorLedger, syncPref]);

  const [localMetrics, setLocalMetrics] = useState<MetricState>(() => {
    try {
      const stored = localStorage.getItem('cardioMetrics');
      if (stored) return JSON.parse(stored);
    } catch (e) {}
    return { casesGenerated: 0, evaluations: [] };
  });

  const metrics = user && syncPref !== 'local' ? firebaseDb.metrics : localMetrics;

  const [localErrorLedger, setLocalErrorLedger] = useState<ErrorLedgerItem[]>(() => {
    try {
      const stored = localStorage.getItem('cardio_error_ledger');
      if (stored) return JSON.parse(stored);
    } catch (e) {}
    return [];
  });

  const errorLedger = user && syncPref !== 'local' ? firebaseDb.errorLedger : localErrorLedger;

  const saveMetrics = (newMetrics: MetricState) => {
    if (syncPref === 'local' || syncPref === 'both' || !user) {
      setLocalMetrics(newMetrics);
      localStorage.setItem('cardioMetrics', JSON.stringify(newMetrics));
    }
    if (user && (syncPref === 'cloud' || syncPref === 'both')) {
      firebaseDb.setMetrics(newMetrics);
    }
  };

  const updateErrorLedger = (newLedger: ErrorLedgerItem[]) => {
    if (syncPref === 'local' || syncPref === 'both' || !user) {
      setLocalErrorLedger(newLedger);
      localStorage.setItem('cardio_error_ledger', JSON.stringify(newLedger));
    }
    if (user && (syncPref === 'cloud' || syncPref === 'both')) {
      firebaseDb.setErrorLedger(newLedger);
    }
  };

  useEffect(() => {
    if (isTyping) {
      const timer = setTimeout(() => {
        setPlanHistory(prev => {
          const newHistory = prev.slice(0, historyIndex + 1);
          const last = newHistory[newHistory.length - 1];
          if (JSON.stringify(last) !== JSON.stringify(planData)) {
            newHistory.push(planData);
            setHistoryIndex(newHistory.length);
            return newHistory;
          }
          return prev;
        });
        setIsTyping(false);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [planData, isTyping, historyIndex]);

  const handlePlanChange = (field: keyof typeof emptyPlan, value: string) => {
    setPlanData(prev => ({ ...prev, [field]: value }));
    setIsTyping(true);
  };

  const handleUndo = () => {
    setIsTyping(false);
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setPlanData(planHistory[newIndex]);
    }
  };

  const handleRedo = () => {
    setIsTyping(false);
    if (historyIndex < planHistory.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      setPlanData(planHistory[newIndex]);
    }
  };

  const loadUserPlan = (plan: string | null) => {
    if (!plan) {
      setLegacyPlan(null);
      setPlanData(emptyPlan);
      setPlanHistory([emptyPlan]);
      setHistoryIndex(0);
      setIsTyping(false);
    } else {
      setLegacyPlan(plan);
      setPlanData(emptyPlan);
      setPlanHistory([emptyPlan]);
      setHistoryIndex(0);
      setIsTyping(false);
    }
  };

  const getUserPlanString = () => {
    if (legacyPlan !== null) return legacyPlan;
    return `### 1. ${t('differentialDiagnosis')}\n${planData.diagnosis.trim() || 'None'}\n\n### 2. ${t('diagnosticWorkup')}\n${planData.workup.trim() || 'None'}\n\n### 3. ${t('immediateManagement')}\n${planData.management.trim() || 'None'}\n\n### 4. ${t('disposition')}\n${planData.disposition.trim() || 'None'}`;
  };

  const hasPlanData = legacyPlan !== null || planData.diagnosis.trim() !== '' || planData.workup.trim() !== '' || planData.management.trim() !== '' || planData.disposition.trim() !== '';

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const shareId = urlParams.get('shareId');
    if (shareId) {
      setLoadingCase(true);
      fetch(`/api/shared-case/${shareId}`)
        .then(res => res.json())
        .then(data => {
          if (data.error) throw new Error(data.error);
          setCaseText(data.caseText || '');
          loadUserPlan(data.userPlan || '');
          setEvaluation(data.evaluation || '');
          setCurrentSubspecialty(data.subspecialty || '');
          setEvalConfidence(data.evalConfidence || null);
          
          setIsReadOnlyView(true);
          
          setSharedLinkId(shareId);
        })
        .catch(err => {
          logger.error('Failed to load shared case:', err);
          toast.error('Failed to load shared case.');
        })
        .finally(() => {
          setLoadingCase(false);
          // clear url without reload
          window.history.replaceState({}, '', window.location.pathname);
        });
    }
  }, []);

  const shareCase = async () => {
    if (!caseText) return;
    if (sharedLinkId) {
      const url = `${window.location.origin}/?shareId=${sharedLinkId}`;
      await navigator.clipboard.writeText(url);
      toast.success('Share link copied to clipboard!');
      return;
    }

    setSharing(true);
    try {
      const res = await fetchWithRetry('/api/share-case', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseText,
          userPlan: getUserPlanString(),
          evaluation,
          subspecialty: currentSubspecialty,
          evalConfidence
        })
      });
      const data = await res.json();
      if (data.id) {
        setSharedLinkId(data.id);
        const url = `${window.location.origin}/?shareId=${data.id}`;
        await navigator.clipboard.writeText(url);
        toast.success('Share link created and copied to clipboard!');
      }
    } catch (err) {
      logger.error('Failed to share case:', err);
      toast.error('Failed to share case.');
    } finally {
      setSharing(false);
    }
  };

  const saveCurrentCase = () => {
    if (!caseText || !hasPlanData || !evaluation) return;
    const currentUserPlan = getUserPlanString();
    
    const newCase = {
      id: Date.now().toString(),
      date: new Date().toISOString(),
      caseText,
      userPlan: currentUserPlan,
      evaluation,
      subspecialty: currentSubspecialty,
      evalConfidence
    };

    if (syncPref === 'local' || syncPref === 'both' || !user) {
      const newSavedCases = metrics.savedCases || [];
      const newMetrics = {
        ...metrics,
        savedCases: [
          newCase,
          ...newSavedCases
        ]
      };
      setLocalMetrics(newMetrics);
      localStorage.setItem('cardioMetrics', JSON.stringify(newMetrics));
    }

    if (user && (syncPref === 'cloud' || syncPref === 'both')) {
      saveCaseToDb(newCase);
    }
    
    toast.success('Case saved successfully!');
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim() || isChatLoading) return;
    const newMessages = [...chatMessages, { role: 'user' as const, parts: [{ text: chatInput }] }];
    setChatMessages(newMessages);
    setChatInput('');
    setIsChatLoading(true);
    
    try {
      const res = await fetchWithRetry('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: newMessages, language, persona: chatPersona }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      
      setChatMessages([...newMessages, { role: 'model', parts: [{ text: data.text }] }]);
    } catch (err) {
      logger.error('Chat error:', err);
      setChatMessages([...newMessages, { role: 'model', parts: [{ text: 'Sorry, I encountered an error. Please try again.' }] }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const generateCase = async () => {
    setLoadingCase(true);
    setCaseError(null);
    setCaseText('');
    loadUserPlan('');
    setEvaluation('');
    setEvalConfidence(null);
    setCurrentMissedConcepts([]);
    setIsReadOnlyView(false);
    setSharedLinkId(null);
    
    // Pick due error ledger concepts
    const dueItems = getItemsToReview(errorLedger).slice(0, 3);
    const conceptsToTest = dueItems.map(i => i.concept);
    setTestedConcepts(conceptsToTest);

    try {
      const res = await fetchWithRetry('/api/generate-case', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...caseConfig, language, conceptsToTest }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setCaseText(data.text);
      if (data.vitals) setVitals(data.vitals);
      const subspecialty = data.subspecialty || 'General Cardiology';
      setCurrentSubspecialty(subspecialty);
      
      const newCasesCache = [
        { date: new Date().toISOString(), text: data.text, subspecialty },
        ...(metrics.casesCache || [])
      ].slice(0, 5);

      const newGeneratedBySubspecialty = { ...(metrics.generatedBySubspecialty || {}) };
      newGeneratedBySubspecialty[subspecialty] = (newGeneratedBySubspecialty[subspecialty] || 0) + 1;

      const newMetrics = { 
        ...metrics, 
        casesGenerated: (metrics.casesGenerated || 0) + 1, 
        casesCache: syncPref === 'local' || syncPref === 'both' || !user ? newCasesCache : metrics.casesCache,
        generatedBySubspecialty: newGeneratedBySubspecialty
      };
      
      saveMetrics(newMetrics);
      
      if (user && (syncPref === 'cloud' || syncPref === 'both')) {
        firebaseDb.addCaseCache({
          date: new Date().toISOString(),
          text: data.text,
          subspecialty
        });
      }
    } catch (err: any) {
      logger.error('Generate case error:', err);
      const isOverloaded = err.status === 503 || err.message?.toLowerCase().includes('busy') || err.message?.toLowerCase().includes('demand');
      const isQuota = err.status === 429 || err.message?.toLowerCase().includes('quota');
      
      let msg = 'Failed to generate case. Please try again.';
      if (isOverloaded) msg = 'All AI models are currently at peak capacity. We attempted fallback models but they are also busy.';
      if (isQuota) msg = 'It looks like the global usage quota for these AI models has been reached for today.';
      
      setCaseError(msg);
    } finally {
      setLoadingCase(false);
    }
  };

  const evaluatePlan = async () => {
    if (!hasPlanData) return;
    setLoadingEval(true);
    try {
      const currentUserPlan = getUserPlanString();
      const res = await fetchWithRetry('/api/evaluate-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caseText, userPlan: currentUserPlan, language }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setEvaluation(data.text);
      setEvalConfidence(data.confidence);
      
      // Handle spaced repetition logic for Error Ledger
      const returnedMissed = new Set(data.missedConcepts || []) as Set<string>;
      setCurrentMissedConcepts(Array.from(returnedMissed));
      
      let updatedLedger = [...errorLedger];
      
      // For any previously tested concepts, check if they were missed again
      for (const concept of testedConcepts) {
        const itemIndex = updatedLedger.findIndex(item => item.concept === concept);
        if (itemIndex !== -1) {
          const isMissedAgain = returnedMissed.has(concept);
          // If missed again, grade = 1 (Again), if not missed, grade = 3 (Good)
          updatedLedger[itemIndex] = calculateNextReview(updatedLedger[itemIndex], isMissedAgain ? 1 : 3);
        }
      }
      
      // Add new missed concepts to ledger
      for (const concept of Array.from(returnedMissed) as string[]) {
        if (!updatedLedger.some(item => item.concept === concept)) {
          updatedLedger.push({
            id: crypto.randomUUID(),
            concept,
            dateAdded: new Date().toISOString(),
            interval: 1,
            repetition: 0,
            easeFactor: 2.5,
            nextReviewDate: Date.now() + 24 * 60 * 60 * 1000 // due in 1 day
          });
        }
      }
      
      updateErrorLedger(updatedLedger);
      
      const newMetrics = {
        ...metrics,
        evaluations: syncPref === 'local' || syncPref === 'both' || !user ? [
          ...metrics.evaluations,
          { date: new Date().toISOString(), subspecialty: currentSubspecialty, score: data.score || 0 }
        ] : metrics.evaluations
      };
      
      saveMetrics(newMetrics);
      
      if (user && (syncPref === 'cloud' || syncPref === 'both')) {
        firebaseDb.addEvaluation({
          date: new Date().toISOString(),
          subspecialty: currentSubspecialty,
          score: data.score || 0
        });
      }
    } catch (err: any) {
      logger.error('Evaluate plan error:', err);
      const isOverloaded = err.status === 503 || err.message?.toLowerCase().includes('busy') || err.message?.toLowerCase().includes('demand');
      const isQuota = err.status === 429 || err.message?.toLowerCase().includes('quota');
      
      let hint = 'Failed to evaluate plan.';
      if (isOverloaded) hint = 'Models are busy. Try clicking evaluate again in 10 seconds.';
      if (isQuota) hint = 'Daily usage limit reached. Detailed evaluations are heavy on resources.';
      
      toast.error(hint, {
        action: isOverloaded ? {
          label: 'Retry Now',
          onClick: () => evaluatePlan()
        } : undefined
      });
    } finally {
      setLoadingEval(false);
    }
  };

  return (
    <div dir={language === 'ar' ? 'rtl' : 'ltr'} className={`fixed inset-0 bg-transparent flex font-sans text-text-main overflow-hidden ${language === 'ar' ? 'font-arabic' : ''}`}>
      
      {/* Sidebar Overlay for Mobile */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 z-[60] bg-black/50 lg:hidden" 
          onClick={() => setIsSidebarOpen(false)} 
        />
      )}

      {/* Sidebar Navigation */}
      <aside className={`fixed inset-y-0 z-[70] flex flex-col w-64 bg-sidebar text-sidebar-text transition-transform duration-300 lg:relative lg:translate-x-0 ${language === 'ar' ? 'right-0 translate-x-full lg:translate-x-0' : 'left-0 -translate-x-full lg:translate-x-0'} ${isSidebarOpen ? 'translate-x-0' : ''} shrink-0`}>
        <div className="h-16 flex items-center px-4 lg:px-6 border-b border-sidebar-hover shrink-0">
          <div className="w-8 h-8 bg-primary rounded-md flex items-center justify-center shrink-0">
            <Stethoscope className="w-5 h-5 text-primary-fg" />
          </div>
          <h1 className="ml-3 font-bold text-lg text-primary-fg tracking-tight leading-tight">{t('appTitle')}</h1>
          <button 
            className="ml-auto lg:hidden p-2 text-primary-fg/50 hover:text-primary-fg"
            onClick={() => setIsSidebarOpen(false)}
          >
            <X className="w-6 h-6" />
          </button>
        </div>
        
        <nav className="flex-1 overflow-y-auto py-6 px-3 flex flex-col gap-2">
          <button onClick={() => { setView('dashboard'); setIsSidebarOpen(false); }} className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-colors font-semibold ${view === 'dashboard' ? 'bg-primary text-primary-fg' : 'text-text-muted text-opacity-70 hover:bg-sidebar-hover hover:text-primary-fg'}`}>
             <BarChart2 className="w-5 h-5 shrink-0" />
             <span>{t('dashboard')}</span>
          </button>
          <button onClick={() => { setView('simulator'); setIsSidebarOpen(false); }} className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-colors font-semibold ${view === 'simulator' ? 'bg-primary text-primary-fg' : 'text-text-muted text-opacity-70 hover:bg-sidebar-hover hover:text-primary-fg'}`}>
             <FileText className="w-5 h-5 shrink-0" />
             <span>Simulator</span>
          </button>
          <button onClick={() => { setView('study'); setIsSidebarOpen(false); }} className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-colors font-semibold ${view === 'study' ? 'bg-primary text-primary-fg' : 'text-text-muted text-opacity-70 hover:bg-sidebar-hover hover:text-primary-fg'}`}>
             <Brain className="w-5 h-5 shrink-0" />
             <span>{t('spacedRepetition')}</span>
          </button>
          <button onClick={() => { setView('nightshift'); setIsSidebarOpen(false); }} className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-colors font-semibold ${view === 'nightshift' ? 'bg-primary text-primary-fg' : 'text-text-muted text-opacity-70 hover:bg-sidebar-hover hover:text-primary-fg'}`}>
             <Activity className="w-5 h-5 shrink-0 text-danger" />
             <span className="uppercase tracking-widest text-danger">Night Shift</span>
          </button>
          <button onClick={() => { setView('exam'); setIsSidebarOpen(false); }} className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-colors font-semibold ${view === 'exam' ? 'bg-primary text-primary-fg' : 'text-text-muted text-opacity-70 hover:bg-sidebar-hover hover:text-primary-fg'}`}>
             <Timer className="w-5 h-5 shrink-0 text-indigo-400" />
             <span className="uppercase tracking-widest text-indigo-400">Exam Mode</span>
          </button>
          <button onClick={() => { setView('history'); setIsSidebarOpen(false); }} className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-colors font-semibold ${view === 'history' ? 'bg-primary text-primary-fg' : 'text-text-muted text-opacity-70 hover:bg-sidebar-hover hover:text-primary-fg'}`}>
             <History className="w-5 h-5 shrink-0" />
             <span>{t('history')}</span>
          </button>
          <button onClick={() => { setView('saved'); setIsSidebarOpen(false); }} className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-colors font-semibold ${view === 'saved' ? 'bg-primary text-primary-fg' : 'text-text-muted text-opacity-70 hover:bg-sidebar-hover hover:text-primary-fg'}`}>
             <Bookmark className="w-5 h-5 shrink-0" />
             <span>{t('savedCases')}</span>
          </button>
        </nav>
        
        <div className="p-4 border-t border-sidebar-hover shrink-0 flex flex-col gap-2">
          {user ? (
            <button
              onClick={logout}
              className="w-full flex items-center justify-between gap-3 px-3 py-3 rounded-xl bg-sidebar-hover text-primary-fg transition-colors text-sm font-semibold"
            >
              <div className="flex items-center gap-2 overflow-hidden">
                <img src={user.photoURL || `https://ui-avatars.com/api/?name=${user.email}`} alt="avatar" className="w-6 h-6 rounded-full shrink-0" />
                <span className="truncate">{user.displayName || user.email}</span>
              </div>
              <span className="text-xs text-text-muted text-opacity-70 hover:text-primary-fg">Sign out</span>
            </button>
          ) : (
            <button
              onClick={login}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-xl bg-primary hover:bg-primary-hover text-primary-fg transition-colors text-sm font-semibold justify-center"
            >
              Sign in with Google
            </button>
          )}

          <button onClick={() => { setView('settings'); setIsSidebarOpen(false); }} className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-colors font-semibold ${view === 'settings' ? 'bg-primary text-primary-fg' : 'text-text-muted text-opacity-70 hover:bg-sidebar-hover hover:text-primary-fg'}`}>
             <Settings2 className="w-5 h-5 shrink-0" />
             <span>{t('settings')}</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 relative flex flex-col h-full bg-transparent min-w-0 overflow-hidden">
      <AnimatePresence mode="wait">
      {view === 'dashboard' && <motion.div key="dashboard" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }} className="absolute inset-0 z-50 bg-page"><Dashboard metrics={metrics} errorLedger={errorLedger} onClose={() => setView('simulator')} onOpenSidebar={() => setIsSidebarOpen(true)} language={language} /></motion.div>}
      {view === 'study' && <motion.div key="study" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }} className="absolute inset-0 z-50 bg-page"><Study language={language} onClose={() => setView('simulator')} onOpenSidebar={() => setIsSidebarOpen(true)} /></motion.div>}
      {view === 'nightshift' && <motion.div key="nightshift" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }} className="absolute inset-0 z-50 bg-page"><NightShift language={language} onClose={() => setView('simulator')} onOpenSidebar={() => setIsSidebarOpen(true)} /></motion.div>}
      {view === 'exam' && <motion.div key="exam" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }} className="absolute inset-0 z-50 bg-page"><ExamMode language={language} onClose={() => setView('simulator')} onOpenSidebar={() => setIsSidebarOpen(true)} /></motion.div>}
      {view === 'settings' && <motion.div key="settings" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }} className="absolute inset-0 z-50 bg-page"><Settings 
        language={language} 
        setLanguage={setLanguage} 
        caseConfig={caseConfig} 
        setCaseConfig={setCaseConfig} 
        onOpenSidebar={() => setIsSidebarOpen(true)}
        user={user}
        login={login}
        logout={logout}
        syncPref={syncPref}
        setSyncPref={setSyncPref}
        syncCloudDataToLocal={syncCloudDataToLocal}
      /></motion.div>}
      
      {view === 'history' && (
        <motion.div key="history" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }} className="absolute inset-0 z-50 bg-page flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6 md:p-8">
          <div className="w-full max-w-5xl mx-auto">
            <div className="flex flex-col gap-4 mb-8">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <button onClick={() => setIsSidebarOpen(true)} className="p-2 text-text-muted hover:bg-page rounded-lg lg:hidden">
                    <Menu className="w-5 h-5" />
                  </button>
                  <div>
                    <h2 className="text-xl font-bold text-text-main">Case History</h2>
                    <p className="text-sm text-text-muted">Your most recently generated cases</p>
                  </div>
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-text-muted text-opacity-70 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search vignettes..."
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    className="pl-9 pr-4 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary w-full md:w-64"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 card p-4">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-text-muted text-opacity-70" />
                  <span className="text-sm font-semibold text-text-main text-opacity-90">Filters:</span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-text-muted font-medium">Subspecialty:</label>
                  <select
                    value={historySubspecialtyFilter}
                    onChange={(e) => setHistorySubspecialtyFilter(e.target.value)}
                    className="py-1.5 px-3 bg-transparent border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-text-main text-opacity-90 max-w-[150px]"
                  >
                    <option value="All">All Subspecialties</option>
                    {Array.from(new Set((metrics.casesCache || []).map((c: any) => c.subspecialty))).filter(Boolean).map((sub: any) => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-text-muted font-medium">From:</label>
                  <input
                    type="date"
                    value={historyDateStart}
                    onChange={(e) => setHistoryDateStart(e.target.value)}
                    className="py-1.5 px-3 bg-transparent border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-text-main text-opacity-90"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-text-muted font-medium">To:</label>
                  <input
                    type="date"
                    value={historyDateEnd}
                    onChange={(e) => setHistoryDateEnd(e.target.value)}
                    className="py-1.5 px-3 bg-transparent border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary text-text-main text-opacity-90"
                  />
                </div>
                {(historyDateStart || historyDateEnd || historySubspecialtyFilter !== 'All') && (
                  <button
                    onClick={() => {
                      setHistoryDateStart('');
                      setHistoryDateEnd('');
                      setHistorySubspecialtyFilter('All');
                    }}
                    className="text-xs text-primary hover:text-primary-hover font-medium bg-primary/10 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors ml-auto"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-6">
              {(() => {
                let filteredHistory = metrics.casesCache || [];
                
                if (historySearch) {
                  filteredHistory = filteredHistory.filter(c => 
                    c.text.toLowerCase().includes(historySearch.toLowerCase()) || 
                    c.subspecialty.toLowerCase().includes(historySearch.toLowerCase())
                  );
                }

                if (historySubspecialtyFilter !== 'All') {
                  filteredHistory = filteredHistory.filter(c => c.subspecialty === historySubspecialtyFilter);
                }

                if (historyDateStart) {
                  const startDate = new Date(historyDateStart);
                  startDate.setHours(0, 0, 0, 0);
                  filteredHistory = filteredHistory.filter(c => new Date(c.date) >= startDate);
                }

                if (historyDateEnd) {
                  const endDate = new Date(historyDateEnd);
                  endDate.setHours(23, 59, 59, 999);
                  filteredHistory = filteredHistory.filter(c => new Date(c.date) <= endDate);
                }

                if (filteredHistory.length === 0) {
                  return (
                    <div className="flex items-center justify-center h-48 bg-surface border border-border border-dashed rounded-xl text-text-muted text-opacity-70">
                      {metrics.casesCache?.length ? t('noMatchingCases') : t('noCasesGeneratedYet')}
                    </div>
                  );
                }

                return filteredHistory.map((c, idx) => (
                  <div key={idx} className="card p-6 flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-block px-2 py-0.5 bg-primary/10 border border-primary/20 text-primary-hover text-[10px] font-bold uppercase rounded tracking-wider">
                        {c.subspecialty}
                      </span>
                      <span className="text-xs text-text-muted text-opacity-70 font-medium">
                        {new Date(c.date).toLocaleString()}
                      </span>
                    </div>
                    <div className="markdown-body text-text-main text-opacity-90 text-sm h-64 overflow-y-auto border border-border border-opacity-50 p-4 rounded-lg bg-transparent">
                      <Markdown>{formatVignette(c.text)}</Markdown>
                    </div>
                    <div className="flex justify-end">
                      <button 
                        onClick={() => {
                          setCaseText(c.text);
                          setCurrentSubspecialty(c.subspecialty);
                          loadUserPlan('');
                          setEvaluation('');
                          setView('simulator');
                        }}
                        className="px-4 py-2 bg-sidebar text-primary-fg text-sm font-semibold rounded-lg hover:bg-sidebar-hover transition-colors shadow-sm"
                      >
                        Load This Case
                      </button>
                    </div>
                  </div>
                ));
              })()}
            </div>
          </div>
          </div>
        </motion.div>
      )}

      {view === 'saved' && (
        <motion.div key="saved" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }} className="absolute inset-0 z-50 bg-page flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6 md:p-8">
          <div className="w-full max-w-5xl mx-auto">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
              <div className="flex items-center gap-4">
                  <button onClick={() => setIsSidebarOpen(true)} className="p-2 text-text-muted hover:bg-page rounded-lg lg:hidden">
                    <Menu className="w-5 h-5" />
                  </button>
                <div>
                  <h2 className="text-xl font-bold text-text-main">Saved Cases</h2>
                  <p className="text-sm text-text-muted">Your fully evaluated, saved clinical cases</p>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              {metrics.savedCases && metrics.savedCases.length > 0 ? (
                metrics.savedCases.map((c) => (
                  <motion.div key={c.id} whileHover={{ y: -4, boxShadow: "0 10px 30px rgba(0,0,0,0.1)" }} className="card p-6 flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-block px-2 py-0.5 bg-primary/10 border border-primary/20 text-primary-hover text-[10px] font-bold uppercase rounded tracking-wider">
                        {c.subspecialty}
                      </span>
                      <span className="text-xs text-text-muted text-opacity-70 font-medium">
                        {new Date(c.date).toLocaleString()}
                      </span>
                    </div>
                    <div className="markdown-body text-text-main text-opacity-90 text-sm h-32 overflow-y-auto border border-border border-opacity-50 p-4 rounded-lg bg-transparent">
                      <Markdown>{formatVignette(c.caseText).substring(0, 300) + '...'}</Markdown>
                    </div>
                    <div className="flex justify-end gap-3">
                      <button 
                        onClick={() => {
                          if (user && (syncPref === 'cloud' || syncPref === 'both')) {
                            deleteSavedCase(c.id);
                          }
                          if (syncPref === 'local' || syncPref === 'both' || !user) {
                            saveMetrics({
                              ...metrics,
                              savedCases: metrics.savedCases?.filter(sc => sc.id !== c.id) || []
                            });
                          }
                        }}
                        className="px-4 py-2 bg-page text-danger-fg text-sm font-semibold rounded-lg hover:bg-danger-bg transition-colors shadow-sm"
                      >
                        Delete
                      </button>
                      <button 
                        onClick={() => {
                          setCaseText(c.caseText);
                          setCurrentSubspecialty(c.subspecialty);
                          loadUserPlan(c.userPlan);
                          setEvaluation(c.evaluation);
                          setEvalConfidence(c.evalConfidence || null);
                          setIsReadOnlyView(true);
                          setView('simulator');
                        }}
                        className="px-4 py-2 bg-sidebar text-primary-fg text-sm font-semibold rounded-lg hover:bg-sidebar-hover transition-colors shadow-sm"
                      >
                        Load Evaluation
                      </button>
                    </div>
                  </motion.div>
                ))
              ) : (
                <div className="flex items-center justify-center h-48 bg-surface border border-border border-dashed rounded-xl text-text-muted text-opacity-70">
                  {t('noCasesSavedYet')}
                </div>
              )}
            </div>
          </div>
          </div>
        </motion.div>
      )}
      
      {view === 'simulator' && (
        <motion.div key="simulator" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }} className="absolute inset-0 z-0 flex flex-col bg-page">
          <header className="h-16 bg-surface border-b border-border px-4 md:px-6 lg:px-8 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 md:gap-3">
              <button
                onClick={() => setIsSidebarOpen(true)}
                className="p-2 -ml-2 text-text-muted hover:text-text-main hover:bg-page rounded-lg transition-colors lg:hidden"
              >
                <Menu className="w-6 h-6" />
              </button>
              <div className="w-8 h-8 bg-primary rounded-md flex items-center justify-center shrink-0 lg:hidden">
                <Stethoscope className="w-5 h-5 text-primary-fg" />
              </div>
              <h1 className="font-bold text-base md:text-lg tracking-tight text-text-main line-clamp-1 truncate lg:hidden">{t('appTitle')}</h1>
            </div>
            <div className="flex items-center gap-1.5 md:gap-4 overflow-x-auto no-scrollbar ml-auto">
              {caseText && (
                <>
                  {evaluation && !isReadOnlyView && (
                    <button
                      onClick={saveCurrentCase}
                      className="p-2 text-text-muted hover:text-primary bg-page hover:bg-primary/10 rounded-lg transition-colors flex items-center gap-2"
                      title="Save Case"
                    >
                      <BookmarkPlus className="w-5 h-5" />
                      <span className="text-sm font-semibold hidden lg:inline">Save</span>
                    </button>
                  )}
                  <button
                    onClick={shareCase}
                    disabled={sharing}
                    className="p-2 text-text-muted hover:text-primary bg-page hover:bg-primary/10 rounded-lg transition-colors flex items-center gap-2"
                    title="Share Case"
                  >
                    {sharing ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : sharedLinkId ? (
                      <Copy className="w-5 h-5" />
                    ) : (
                      <Share2 className="w-5 h-5" />
                    )}
                    <span className="text-sm font-semibold hidden lg:inline">
                      {sharedLinkId ? 'Copy Link' : 'Share'}
                    </span>
                  </button>
                </>
              )}
              <button
                onClick={generateCase}
                disabled={loadingCase || loadingEval}
                className="px-4 py-2 bg-primary hover:bg-primary-hover disabled:opacity-50 text-primary-fg rounded-lg text-sm font-semibold shadow-sm transition-colors flex items-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${loadingCase ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{t('generateCase')}</span>
              </button>
            </div>
          </header>

          <main className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
            {/* Mobile Tabs */}
            <div className="lg:hidden flex bg-surface border-b border-border shrink-0">
              <button 
                className={`flex-1 py-3 text-[11px] sm:text-xs font-bold uppercase tracking-wider border-b-2 transition-colors ${mobileTab === 'case' ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:bg-transparent'}`}
                onClick={() => setMobileTab('case')}
              >
                {t('clinicalVignette')}
              </button>
              <button 
                className={`flex-1 py-3 text-[11px] sm:text-xs font-bold uppercase tracking-wider border-b-2 transition-colors ${mobileTab === 'plan' ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:bg-transparent'}`}
                onClick={() => setMobileTab('plan')}
                disabled={!caseText && loadingCase}
              >
                {t('managementPlan')}
              </button>
            </div>

            {/* Left Column: The Case */}
            <section className={`${mobileTab === 'case' ? 'flex' : 'hidden'} lg:flex w-full lg:w-1/2 flex-1 bg-surface lg:border-r border-border flex-col shrink-0 min-h-0 relative`}>
              <div className="p-6 border-b border-border border-opacity-50 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-text-muted text-opacity-70" />
                  <h2 className="text-sm font-bold text-text-main uppercase tracking-wide">{t('clinicalVignette')}</h2>
                </div>
                {caseText && currentSubspecialty && (
                  <span className="inline-block px-2 py-0.5 bg-primary/10 border border-primary/20 text-primary-hover text-[10px] font-bold uppercase rounded tracking-wider">
                    {currentSubspecialty}
                  </span>
                )}
              </div>
              
              {caseText && vitals && <div className="px-6 pt-4"><VitalsMonitor data={vitals} /></div>}
                
              {loadingCase ? (
                <div className="flex-1 flex flex-col items-center justify-center text-text-muted text-opacity-70 space-y-4">
                  <RefreshCw className="w-6 h-6 animate-spin text-primary" />
                  <p className="text-xs font-bold uppercase tracking-wide animate-pulse">Generating...</p>
                </div>
              ) : caseError ? (
                <div className="flex-1 flex flex-col items-center justify-center text-danger space-y-4 px-6 text-center">
                  <AlertCircle className="w-8 h-8 text-danger" />
                  <p className="text-sm font-bold uppercase tracking-wide">Generation Failed</p>
                  <p className="text-xs max-w-sm text-balance leading-relaxed mb-4">{caseError}</p>
                  <button
                    onClick={generateCase}
                    className="px-4 py-2 bg-danger-bg hover:bg-red-200 text-danger-fg rounded-lg text-sm font-semibold transition-colors flex items-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Retry Generation
                  </button>
                </div>
              ) : caseText ? (
                <div className="flex-1 flex flex-col overflow-hidden relative min-h-0">
                  <div className="p-6 markdown-body flex-1 overflow-y-auto">
                    <Markdown>{formatVignette(caseText)}</Markdown>
                  </div>
                  {!isReadOnlyView && !evaluation && (
                    <div className="p-4 sm:p-6 pb-20 sm:pb-6 bg-surface border-t border-border shrink-0 z-20 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] w-full">
                      <p className="text-sm font-bold text-text-main text-opacity-90 mb-2">Order Diagnostic Tests</p>
                      <form onSubmit={handleOrderTests} className="flex gap-2">
                        <input
                          type="text"
                          value={testOrderInput}
                          onChange={(e) => setTestOrderInput(e.target.value)}
                          placeholder="e.g. ECG, Troponin, CXR, Echo..."
                          disabled={orderingTests || !!evaluation}
                          className="flex-1 bg-surface border border-border rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:opacity-50"
                          style={{ paddingRight: '3rem' }} // Add some right padding generically
                        />
                        <button
                          type="submit"
                          disabled={!testOrderInput.trim() || orderingTests || !!evaluation}
                          className="px-4 py-2 bg-sidebar-hover text-primary-fg rounded-lg text-sm font-bold hover:bg-black disabled:opacity-50 transition-colors flex items-center gap-2 lg:pr-4 pr-16"
                        >
                          {orderingTests ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                          <span className="hidden sm:inline">Order</span>
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-text-muted text-opacity-70 space-y-3 text-center px-6">
                  <div className="w-16 h-16 bg-transparent rounded-full flex items-center justify-center mb-2 border border-border border-opacity-50">
                    <Stethoscope className="w-8 h-8 text-sidebar-text" />
                  </div>
                  <p className="text-sm font-bold text-text-muted text-opacity-90 uppercase tracking-wide">{t('readyForBoards')}</p>
                  <p className="text-xs max-w-sm text-balance text-text-muted leading-relaxed">{t('clickStartSimulation')}</p>
                </div>
              )}
            </section>

            {/* Right Column: User Plan & Evaluation */}
            <section className={`${mobileTab === 'plan' ? 'flex' : 'hidden'} lg:flex w-full lg:w-1/2 flex-1 flex-col bg-transparent shrink-0 min-h-0 relative`}>
              {/* User Input Section */}
              <div className="p-4 lg:p-6 flex flex-col transition-all min-h-0 flex-1">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-4">
                    <h3 className="text-sm font-bold text-text-main uppercase tracking-wide">{t('managementPlan')}</h3>
                    {!evaluation && !isReadOnlyView && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={handleUndo}
                          disabled={historyIndex === 0 || loadingEval || !caseText}
                          className="p-1 text-text-muted text-opacity-70 hover:text-primary hover:bg-primary/10 rounded transition-colors disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-text-muted text-opacity-70"
                          title="Undo"
                        >
                          <Undo2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={handleRedo}
                          disabled={historyIndex >= planHistory.length - 1 || loadingEval || !caseText}
                          className="p-1 text-text-muted text-opacity-70 hover:text-primary hover:bg-primary/10 rounded transition-colors disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-text-muted text-opacity-70"
                          title="Redo"
                        >
                          <Redo2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                  {evaluation && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                </div>
                {legacyPlan !== null ? (
                  <textarea
                    value={legacyPlan}
                    readOnly
                    disabled
                    className="flex-1 p-4 bg-surface border border-border rounded-xl shadow-inner text-sm whitespace-pre-wrap resize-none disabled:opacity-80 text-text-main text-opacity-90"
                  />
                ) : (
                  <div className="flex-1 overflow-y-auto pr-1 flex flex-col gap-4 min-h-0">
                   {/* Mobile Section Selector */}
                   <div className="lg:hidden flex overflow-x-auto no-scrollbar gap-2 mb-2 pb-1 shrink-0">
                      {(['diagnosis', 'workup', 'management', 'disposition'] as const).map((sec) => (
                        <button
                          key={sec}
                          onClick={() => setActivePlanSection(sec)}
                          className={`px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider whitespace-nowrap transition-all border ${activePlanSection === sec ? 'bg-primary border-primary text-primary-fg shadow-sm' : 'bg-surface border-border text-text-muted'}`}
                        >
                          {sec === 'diagnosis' ? '1. Diff' : sec === 'workup' ? '2. Workup' : sec === 'management' ? '3. Mgmt' : '4. Disp'}
                        </button>
                      ))}
                   </div>

                   <div className={`flex flex-col gap-1.5 shrink-0 ${activePlanSection === 'diagnosis' ? 'block' : 'hidden lg:block'}`}>
                     <label className="text-xs font-bold text-text-muted text-opacity-90">1. {t('differentialDiagnosis')}</label>
                     <textarea
                       value={planData.diagnosis}
                       onChange={e => handlePlanChange('diagnosis', e.target.value)}
                       disabled={loadingEval || !caseText || !!evaluation || isReadOnlyView}
                       placeholder={t('listPotentialDiagnoses')}
                       className="w-full p-3 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none placeholder:text-sidebar-text text-text-main text-opacity-90 disabled:opacity-75 disabled:cursor-not-allowed min-h-[120px] lg:min-h-[80px]"
                     />
                   </div>
                   <div className={`flex flex-col gap-1.5 shrink-0 ${activePlanSection === 'workup' ? 'block' : 'hidden lg:block'}`}>
                     <label className="text-xs font-bold text-text-muted text-opacity-90">2. {t('diagnosticWorkup')}</label>
                     <textarea
                       value={planData.workup}
                       onChange={e => handlePlanChange('workup', e.target.value)}
                       disabled={loadingEval || !caseText || !!evaluation || isReadOnlyView}
                       placeholder={t('testsImagingLabs')}
                       className="w-full p-3 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none placeholder:text-sidebar-text text-text-main text-opacity-90 disabled:opacity-75 disabled:cursor-not-allowed min-h-[120px] lg:min-h-[80px]"
                     />
                   </div>
                   <div className={`flex flex-col gap-1.5 shrink-0 ${activePlanSection === 'management' ? 'block' : 'hidden lg:block'}`}>
                     <label className="text-xs font-bold text-text-muted text-opacity-90">3. {t('immediateManagement')}</label>
                     <textarea
                       value={planData.management}
                       onChange={e => handlePlanChange('management', e.target.value)}
                       disabled={loadingEval || !caseText || !!evaluation || isReadOnlyView}
                       placeholder={t('acuteTherapiesMeds')}
                       className="w-full p-3 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none placeholder:text-sidebar-text text-text-main text-opacity-90 disabled:opacity-75 disabled:cursor-not-allowed min-h-[120px] lg:min-h-[80px]"
                     />
                   </div>
                   <div className={`flex flex-col gap-1.5 shrink-0 ${activePlanSection === 'disposition' ? 'block' : 'hidden lg:block'}`}>
                     <label className="text-xs font-bold text-text-muted text-opacity-90">4. {t('disposition')}</label>
                     <textarea
                       value={planData.disposition}
                       onChange={e => handlePlanChange('disposition', e.target.value)}
                       disabled={loadingEval || !caseText || !!evaluation || isReadOnlyView}
                       placeholder={t('admissionLevelOfCare')}
                       className="w-full p-3 bg-surface border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none placeholder:text-sidebar-text text-text-main text-opacity-90 disabled:opacity-75 disabled:cursor-not-allowed min-h-[120px] lg:min-h-[80px]"
                     />
                   </div>
                  </div>
                )}
                {!evaluation && !isReadOnlyView && (
                  <div className="mt-4 pb-20 sm:pb-0 flex items-center justify-between shrink-0 gap-2">
                    <button
                      onClick={() => {
                        setIsChatOpen(true);
                        setChatPersona('senior');
                        const adviceMsg = `Looking at the current case: ${caseText.substring(0, 100)}..., what should I keep in mind for my management plan?`;
                        setChatInput(adviceMsg);
                      }}
                      disabled={!caseText || loadingEval}
                      className="flex-1 px-4 py-2.5 bg-primary/10 text-primary border border-primary/20 rounded-lg text-xs font-bold hover:bg-indigo-100 transition-all flex items-center justify-center gap-2"
                    >
                      <Brain className="w-4 h-4" />
                      Ask Senior Advice
                    </button>
                    <button
                      onClick={evaluatePlan}
                      disabled={!hasPlanData || loadingEval || !caseText}
                      className="flex-[2] px-6 py-2.5 bg-sidebar text-primary-fg rounded-lg text-sm font-bold shadow hover:bg-black disabled:bg-slate-400 transition-all flex items-center justify-center gap-2"
                    >
                      {loadingEval ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4 ml-0.5" />
                      )}
                      {loadingEval ? t('loading') : t('evaluateStrategy')}
                    </button>
                  </div>
                )}
                

              </div>

              {/* Evaluation Review Section (Appears after submission) */}
              {evaluation && (
                <div className="flex-1 p-6 bg-page/50 border-t border-border overflow-y-auto min-h-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-border flex items-center justify-center shrink-0">
                        <AlertCircle className="w-3.5 h-3.5 text-text-muted text-opacity-90" />
                      </div>
                      <h3 className="text-sm font-bold text-text-main text-opacity-90 uppercase tracking-wide">Guideline evaluation & rationale</h3>
                    </div>
                    {evalConfidence !== null && (
                      <div className="flex items-center gap-2 bg-surface px-3 py-1.5 rounded-full border border-border shadow-sm self-start sm:self-auto shrink-0">
                        <span className="text-xs font-bold text-text-muted uppercase tracking-wider">AI Confidence:</span>
                        <span className={`text-sm font-bold ${evalConfidence >= 80 ? 'text-success' : evalConfidence >= 50 ? 'text-amber-500' : 'text-danger'}`}>{evalConfidence}%</span>
                      </div>
                    )}
                  </div>
                  <div className="markdown-body p-5 bg-surface rounded-lg border border-border shadow-sm">
                    <Markdown 
                      components={{
                        strong: ({node, ...props}) => {
                          const text = extractText(props.children);
                          const isCitation = /(ESC|AHA|ACC)/i.test(text) && /Guideline/i.test(text);
                          return <strong className={isCitation ? "text-primary font-bold bg-primary/10/50 px-1 rounded" : "font-bold text-text-main"} {...props} />;
                        },
                        a: ({node, ...props}) => {
                          const text = extractText(props.children);
                          const isCitation = /(ESC|AHA|ACC)/i.test(text) && /Guideline/i.test(text);
                          return <a className={isCitation ? "text-primary font-bold hover:underline" : "text-primary hover:underline"} target="_blank" rel="noopener noreferrer" {...props} />;
                        }
                      }}
                    >
                      {evaluation}
                    </Markdown>
                  </div>
                  {currentMissedConcepts.length > 0 && (
                    <div className="mt-4 bg-danger-bg border border-danger-bg border-opacity-50 rounded-lg p-5 shadow-sm">
                      <div className="flex items-center gap-2 mb-3">
                        <Brain className="w-5 h-5 text-danger" />
                        <h4 className="text-sm font-bold text-danger-fg uppercase tracking-wide">Added to Error Ledger</h4>
                      </div>
                      <p className="text-sm text-danger-fg mb-3">
                        The AI noted significant omissions. They will be seamlessly woven into your future cases to test your retention via spaced repetition.
                      </p>
                      <ul className="space-y-2">
                        {currentMissedConcepts.map((concept, idx) => {
                          const ledgerItem = errorLedger.find(item => item.concept === concept);
                          return (
                            <li key={idx} className="bg-surface px-4 py-3 rounded-lg shadow-sm border border-danger-bg border-opacity-50 flex flex-col gap-1">
                              <span className="text-sm font-bold text-text-main">{concept}</span>
                              {ledgerItem && (
                                <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-xs text-text-muted font-medium">
                                  <span>
                                    Identified: {new Date(ledgerItem.dateAdded).toLocaleDateString()}
                                  </span>
                                  <span>
                                    Next review: {new Date(ledgerItem.nextReviewDate).toLocaleDateString()}
                                  </span>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          </main>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Persistent Chatbot UI */}
      <div className={`fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-[100] transition-all duration-300 ease-in-out ${isChatOpen ? 'w-[calc(100vw-2rem)] sm:w-80 h-[500px] max-h-[calc(100vh-6rem)] flex flex-col bg-surface rounded-2xl shadow-2xl border border-border overflow-hidden translate-y-0 opacity-100' : 'w-14 h-14 rounded-full translate-y-0 opacity-100'}`}>
        {!isChatOpen ? (
          <button
            onClick={() => setIsChatOpen(true)}
            className="w-full h-full bg-primary hover:bg-primary-hover text-primary-fg rounded-full flex items-center justify-center shadow-lg transition-transform hover:scale-105"
            aria-label="Open Chat"
          >
            <MessageCircle className="w-6 h-6" />
          </button>
        ) : (
          <>
            <div className="bg-sidebar text-primary-fg p-4 flex flex-col shrink-0">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-primary text-opacity-80" />
                  <h3 className="font-bold text-sm tracking-wide">{t('chatAssistant')}</h3>
                </div>
                <button 
                  onClick={() => setIsChatOpen(false)}
                  className="text-text-muted text-opacity-70 hover:text-primary-fg transition-colors"
                  aria-label="Close Chat"
                >
                  <Minimize2 className="w-5 h-5" />
                </button>
              </div>
              
              <div className="flex overflow-x-auto no-scrollbar gap-2 pb-1">
                {(['default', 'senior', 'surgeon', 'nephrologist', 'radiologist'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setChatPersona(p)}
                    className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all border shrink-0 ${chatPersona === p ? 'bg-primary border-primary text-primary-fg' : 'bg-sidebar-hover border-sidebar-hover text-text-muted text-opacity-70 hover:text-primary-fg'}`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-transparent">
              <AnimatePresence>
              {chatMessages.map((msg, idx) => (
                <motion.div key={idx} initial={{ opacity: 0, scale: 0.9, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] rounded-2xl px-4 py-2 ${msg.role === 'user' ? 'bg-primary text-primary-fg rounded-br-sm' : 'bg-surface border border-border text-text-main rounded-bl-sm shadow-sm'}`}>
                    <div className="text-sm prose prose-sm prose-p:my-1">
                      <Markdown>
                        {msg.parts[0].text}
                      </Markdown>
                    </div>
                  </div>
                </motion.div>
              ))}
              </AnimatePresence>
              {isChatLoading && (
                <div className="flex justify-start">
                  <div className="bg-surface border border-border text-text-muted rounded-2xl rounded-bl-sm px-4 py-3 shadow-sm flex items-center gap-1.5">
                    <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 border-t border-border bg-surface shrink-0">
              <form 
                onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }}
                className="relative flex items-center"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask about guidelines..."
                  className="w-full bg-transparent border border-border rounded-full pl-4 pr-12 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                  disabled={isChatLoading}
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || isChatLoading}
                  className="absolute right-1.5 p-1.5 bg-primary text-primary-fg rounded-full hover:bg-primary-hover disabled:opacity-50 disabled:bg-sidebar-hover transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </>
        )}
      </div>

      <ImageModal lastImagePrompt={lastImagePrompt} onClose={() => setLastImagePrompt(null)} />
      <ModelIndicator />
      </div>
    </div>
  );
}
