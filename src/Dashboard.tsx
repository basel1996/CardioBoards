import React, { useMemo, useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { ArrowLeft, Target, BookOpen, Activity, Filter, Info, Download, Printer, Brain, Bell, Mail, Smartphone , Menu} from 'lucide-react';
import { Language, useTranslation } from './translations';
import { toast } from 'sonner';
import { motion } from 'motion/react';

interface MetricState {
  casesGenerated: number;
  evaluations: { date: string; subspecialty: string; score: number }[];
  casesCache?: { date: string; text: string; subspecialty: string }[];
  savedCases?: { id: string; date: string; caseText: string; userPlan: string; evaluation: string; subspecialty: string; evalConfidence: number | null }[];
  generatedBySubspecialty?: Record<string, number>;
}

interface ErrorLedgerItem {
  id: string;
  concept: string;
  dateAdded: string;
  interval: number;
  repetition: number;
  easeFactor: number;
  nextReviewDate: number;
}

interface DashboardProps {
  metrics: MetricState;
  errorLedger: ErrorLedgerItem[];
  onClose: () => void;
  onOpenSidebar: () => void;
  language: Language;
}

const COLORS = ['var(--color-primary)', 'var(--color-success)', 'var(--color-danger)', '#f59e0b', '#8b5cf6', '#06b6d4'];

export default function Dashboard({ metrics, errorLedger, onClose, onOpenSidebar, language }: DashboardProps) {
  const [selectedSubspecialty, setSelectedSubspecialty] = useState<string>('All');
  const t = useTranslation(language);

  if (!metrics) {
    return (
      <div className="absolute inset-0 z-50 bg-page flex items-center justify-center">
        <Activity className="w-8 h-8 text-primary animate-pulse" />
      </div>
    );
  }

  const uniqueSubspecialties = useMemo(() => {
    if (!metrics.evaluations) return ['All'];
    const list = Array.from(new Set(metrics.evaluations.map(e => e.subspecialty).filter(Boolean)));
    return ['All', ...list];
  }, [metrics]);

  const filteredEvaluations = useMemo(() => {
    if (!metrics?.evaluations) return [];
    if (selectedSubspecialty === 'All') return metrics.evaluations;
    return metrics.evaluations.filter(e => e.subspecialty === selectedSubspecialty);
  }, [metrics?.evaluations, selectedSubspecialty]);

  const avgScore = useMemo(() => {
    if (filteredEvaluations.length === 0) return 0;
    const sum = filteredEvaluations.reduce((acc, curr) => acc + curr.score, 0);
    return Math.round(sum / filteredEvaluations.length);
  }, [filteredEvaluations]);

  const subspecialtyData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredEvaluations.forEach((evalItem) => {
      counts[evalItem.subspecialty || 'General Cardiology'] = (counts[evalItem.subspecialty || 'General Cardiology'] || 0) + 1;
    });
    return Object.keys(counts).map((key) => ({
      name: key,
      value: counts[key],
    }));
  }, [filteredEvaluations]);

  const generatedSubspecialtyData = useMemo(() => {
    let counts = { ...(metrics.generatedBySubspecialty || {}) };
    let sum = Object.values(counts).reduce((a, b) => a + b, 0);
    
    if (sum === 0 && metrics.casesGenerated > 0) {
      metrics.casesCache?.forEach(c => {
         counts[c.subspecialty || 'General Cardiology'] = (counts[c.subspecialty || 'General Cardiology'] || 0) + 1;
      });
      sum = Object.values(counts).reduce((a, b) => a + b, 0);
      if (metrics.casesGenerated > sum) {
         counts['Other/Past'] = metrics.casesGenerated - sum;
      }
    } else if (metrics.casesGenerated > sum) {
      counts['Other/Past'] = metrics.casesGenerated - sum;
    }

    return Object.keys(counts).map((key) => ({
      name: key,
      value: counts[key],
    })).filter(x => x.value > 0);
  }, [metrics.generatedBySubspecialty, metrics.casesGenerated, metrics.casesCache]);

  const trendData = useMemo(() => {
    return filteredEvaluations.map((evalItem, i) => ({
      name: `Eval ${i + 1}`,
      score: evalItem.score,
    }));
  }, [filteredEvaluations]);

  const exportCSV = () => {
    if (!metrics.evaluations || metrics.evaluations.length === 0) {
      toast.error(t('noPerformanceData'));
      return;
    }
    const header = "Date,Subspecialty,Score\n";
    const csvRows = metrics.evaluations.map(e => {
      const dateStr = new Date(e.date).toLocaleString().replace(/,/g, '');
      const subspecialty = e.subspecialty || t('generalCardiology');
      return `"${dateStr}","${subspecialty}",${e.score}`;
    });
    
    const blob = new Blob([header + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'cardioboards_performance_data.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="flex-1 flex flex-col items-center p-6 lg:p-8 overflow-y-auto bg-transparent w-full h-full absolute inset-0 z-50 bg-surface print:bg-surface print:static print:h-auto print:overflow-visible"
    >
      <div className="w-full max-w-5xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-4">
            <button onClick={onOpenSidebar} className="p-2 text-text-muted hover:bg-page rounded-lg lg:hidden print:hidden">
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h2 className="text-xl font-bold text-text-main">{t('performanceDashboard')}</h2>
              <p className="text-sm text-text-muted">{t('trackProgress')}</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2 print:hidden flex-wrap">
            <button
              onClick={exportCSV}
              className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg shadow-sm hover:bg-transparent transition-colors text-sm font-medium text-text-main text-opacity-90"
            >
              <Download className="w-4 h-4 text-text-muted" />
              <span>{t('exportCsv')}</span>
            </button>
            <button
              onClick={handlePrint}
              className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg shadow-sm hover:bg-transparent transition-colors text-sm font-medium text-text-main text-opacity-90"
            >
              <Printer className="w-4 h-4 text-text-muted" />
              <span>{t('print')}</span>
            </button>
            <div className="flex items-center gap-2 px-3 py-2 bg-surface border border-border rounded-lg shadow-sm flex-1 md:flex-none">
              <Filter className="w-4 h-4 text-text-muted shrink-0" />
              <select
                value={selectedSubspecialty}
                onChange={(e) => setSelectedSubspecialty(e.target.value)}
                className="bg-transparent text-sm font-medium text-text-main text-opacity-90 outline-none cursor-pointer w-full"
              >
                {uniqueSubspecialties.map(sub => (
                  <option key={sub} value={sub}>{sub}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <motion.div 
            whileHover={{ y: -4, boxShadow: "0 10px 30px rgba(0,0,0,0.1)" }}
            className="group relative card p-6 flex flex-col items-center justify-center gap-4 cursor-default text-center transition-all"
          >
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-48 p-2 bg-sidebar-hover text-primary-fg text-[10px] uppercase tracking-wide rounded shadow-xl z-10">
              {t('totalCasesTooltip')}
            </div>
            <div>
              <p className="text-xs font-bold text-text-muted uppercase tracking-wider">{t('casesGenerated')}</p>
              <p className="big-stat text-text-main mt-2">{metrics.casesGenerated}</p>
            </div>
          </motion.div>
          <motion.div 
            whileHover={{ y: -4, boxShadow: "0 10px 30px rgba(0,0,0,0.1)" }}
            className="group relative card p-6 flex flex-col items-center justify-center gap-4 cursor-default text-center transition-all"
          >
             <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-48 p-2 bg-sidebar-hover text-primary-fg text-[10px] uppercase tracking-wide rounded shadow-xl z-10">
              {t('evaluatedPlansTooltip')}
            </div>
            <div>
              <p className="text-xs font-bold text-text-muted uppercase tracking-wider">
                {selectedSubspecialty === 'All' ? t('plansEvaluated') : t('filteredPlansEvaluated')}
              </p>
              <p className="big-stat text-text-main mt-2">{filteredEvaluations.length}</p>
            </div>
          </motion.div>
          <motion.div 
            whileHover={{ y: -4, boxShadow: "0 10px 30px rgba(0,0,0,0.1)" }}
            className="group relative card p-6 flex flex-col items-center justify-center gap-4 cursor-default text-center transition-all"
          >
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-56 p-2 bg-sidebar-hover text-primary-fg text-[10px] uppercase tracking-wide rounded shadow-xl z-10">
              {t('averageScoreTooltip')}
            </div>
            <div>
              <p className="text-xs font-bold text-text-muted uppercase tracking-wider">{t('avgAdherenceScore')}</p>
              <p className="big-stat text-text-main mt-2">{avgScore}%</p>
            </div>
          </motion.div>
        </div>

        {errorLedger.length > 0 && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="card p-6 mb-8"
          >
            <div className="flex items-center gap-2 mb-6">
              <Brain className="w-5 h-5 text-danger" />
              <h3 className="text-sm font-bold text-text-main uppercase tracking-wide">Identified Knowledge Gaps (Error Ledger)</h3>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {errorLedger.slice(0, 6).map((item, idx) => (
                <div key={idx} className="bg-danger-bg/50 rounded-xl p-4 flex flex-col gap-2">
                  <span className="text-sm font-bold text-text-main line-clamp-1">{item.concept}</span>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-[10px] font-bold text-danger-fg uppercase tracking-tighter">Review Cycle: {item.repetition + 1}</span>
                    <span className="text-[10px] text-text-muted text-opacity-70">Next: {new Date(item.nextReviewDate).toLocaleDateString()}</span>
                  </div>
                  <div className="w-full bg-border h-1 rounded-full overflow-hidden">
                    <div 
                      className="bg-danger-bg0 h-full transition-all duration-500" 
                      style={{ width: `${Math.min(100, (item.interval / 30) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            {errorLedger.length > 6 && (
              <p className="text-xs text-text-muted text-opacity-70 mt-4 text-center">
                + {errorLedger.length - 6} more concepts being tracked for clinical retention
              </p>
            )}
          </motion.div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          <motion.div 
            whileHover={{ y: -4, boxShadow: "0 10px 30px rgba(0,0,0,0.1)" }}
            className="card p-6 transition-all"
          >
            <div className="flex items-center gap-2 mb-6">
              <h3 className="text-sm font-bold text-text-main uppercase tracking-wide">{t('generatedCasesGraph')}</h3>
              <div className="group relative flex items-center cursor-help">
                <Info className="w-4 h-4 text-text-muted text-opacity-70 hover:text-text-muted text-opacity-90 transition-colors" />
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-56 p-2 bg-sidebar-hover text-primary-fg text-[10px] uppercase tracking-wide rounded shadow-xl text-center z-10">
                  {t('generatedCasesTooltip')}
                  <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                </div>
              </div>
            </div>
            {generatedSubspecialtyData.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      isAnimationActive={false}
                      data={generatedSubspecialtyData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {generatedSubspecialtyData.map((entry, index) => (
                        <Cell key={`cell-gen-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip isAnimationActive={false} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex flex-wrap justify-center gap-4 mt-4">
                  {generatedSubspecialtyData.map((entry, index) => (
                    <div key={entry.name} className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></div>
                      <span className="text-xs font-medium text-text-muted text-opacity-90">{entry.name} ({entry.value})</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
               <div className="h-64 flex items-center justify-center text-text-muted text-opacity-70 text-sm">{t('noDataAvailable')}</div>
            )}
          </motion.div>

          <motion.div 
            whileHover={{ y: -4, boxShadow: "0 10px 30px rgba(0,0,0,0.1)" }}
            className="card p-6 transition-all"
          >
            <div className="flex items-center gap-2 mb-6">
              <h3 className="text-sm font-bold text-text-main uppercase tracking-wide">{t('evaluatedBreakdown')}</h3>
              <div className="group relative flex items-center cursor-help">
                <Info className="w-4 h-4 text-text-muted text-opacity-70 hover:text-text-muted text-opacity-90 transition-colors" />
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-56 p-2 bg-sidebar-hover text-primary-fg text-[10px] uppercase tracking-wide rounded shadow-xl text-center z-10">
                  {t('evaluatedBreakdownTooltip')}
                  <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                </div>
              </div>
            </div>
            {subspecialtyData.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      isAnimationActive={false}
                      data={subspecialtyData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {subspecialtyData.map((entry, index) => (
                        <Cell key={`cell-eval-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip isAnimationActive={false} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex flex-wrap justify-center gap-4 mt-4">
                  {subspecialtyData.map((entry, index) => (
                    <div key={entry.name} className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }}></div>
                      <span className="text-xs font-medium text-text-muted text-opacity-90">{entry.name} ({entry.value})</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-text-muted text-opacity-70 text-sm">{t('noDataAvailable')}</div>
            )}
          </motion.div>

          <motion.div 
            whileHover={{ y: -4, boxShadow: "0 10px 30px rgba(0,0,0,0.1)" }}
            className="card p-6 transition-all"
          >
            <div className="flex items-center gap-2 mb-6">
              <h3 className="text-sm font-bold text-text-main uppercase tracking-wide">{t('scoreTrend')}</h3>
              <div className="group relative flex items-center cursor-help">
                <Info className="w-4 h-4 text-text-muted text-opacity-70 hover:text-text-muted text-opacity-90 transition-colors" />
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-56 p-2 bg-sidebar-hover text-primary-fg text-[10px] uppercase tracking-wide rounded shadow-xl text-center z-10">
                  {t('scoreTrendTooltip')}
                  <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                </div>
              </div>
            </div>
            {trendData.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip isAnimationActive={false} cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                    <Bar isAnimationActive={false} dataKey="score" fill="var(--color-primary)" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-text-muted text-opacity-70 text-sm">{t('noDataAvailable')}</div>
            )}
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}
