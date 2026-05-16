import React, { useState, useEffect } from 'react';
import { Settings2, Bell, Mail, Smartphone, Info, Globe, Menu, Brain, ShieldAlert, Palette } from 'lucide-react';
import { toast } from 'sonner';
import { Language, useTranslation } from './translations';
import { useTheme } from './contexts/ThemeContext';

interface SettingsProps {
  language: Language;
  setLanguage: (lang: Language) => void;
  caseConfig: { subspecialty: string; difficulty: string; guidelineFocus: string };
  setCaseConfig: (config: any) => void;
  onOpenSidebar: () => void;
  user: any;
  login: () => void;
  logout: () => void;
  syncPref: 'local' | 'cloud' | 'both';
  setSyncPref: (pref: 'local' | 'cloud' | 'both') => void;
  syncCloudDataToLocal: () => void;
}

export default function Settings({
  language,
  setLanguage,
  caseConfig,
  setCaseConfig,
  onOpenSidebar,
  user,
  login,
  logout,
  syncPref,
  setSyncPref,
  syncCloudDataToLocal
}: SettingsProps) {
  const t = useTranslation(language);
  const { theme, setTheme } = useTheme();
  const [pushEnabled, setPushEnabled] = useState(false);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);

  useEffect(() => {
    if ('Notification' in window) {
      setPushEnabled(Notification.permission === 'granted');
    }
    const savedEmailSetting = localStorage.getItem('emailReminders');
    if (savedEmailSetting === 'true') {
      setEmailEnabled(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handlePushToggle = async () => {
    if (!('Notification' in window)) {
      toast.error('Browser does not support notifications');
      return;
    }
    if (pushEnabled) {
      toast.info('Notifications disabled in app. (Browser may still show them as granted)');
      setPushEnabled(false);
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setPushEnabled(true);
      toast.success('Push notifications enabled!');
      new Notification('Reminders enabled', {
        body: 'We will notify you when it is time to review your concepts.',
      });
    } else {
      toast.error('Notification permission denied. If you are in a preview, you may need to open the app in a new tab.');
    }
  };

  const handleEmailToggle = () => {
    const newVal = !emailEnabled;
    setEmailEnabled(newVal);
    localStorage.setItem('emailReminders', String(newVal));
    if (newVal) {
      toast.success('Email reminders enabled!');
    } else {
      toast.info('Email reminders disabled.');
    }
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      toast.error('Installation is not supported or already installed');
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      toast.success('App installed successfully');
    }
    setDeferredPrompt(null);
  };

  return (
    <div className="absolute inset-0 z-50 bg-page flex flex-col overflow-y-auto" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <div className="sticky top-0 z-10 bg-surface/80 backdrop-blur-md border-b border-border px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={onOpenSidebar} className="p-2 text-text-muted hover:bg-page rounded-lg lg:hidden">
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-text-main">
            <Settings2 className="w-6 h-6" />
            <h2 className="text-xl font-bold">{t('settings')}</h2>
          </div>
        </div>
      </div>

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full space-y-8">
        
        {/* Account and Data Sync */}
        <section className="bg-surface rounded-2xl shadow-sm border border-border overflow-hidden">
          <div className="p-5 border-b border-border border-opacity-50 bg-page flex items-center gap-3">
            <Globe className="w-5 h-5 text-primary" />
            <h3 className="text-base font-bold text-text-main uppercase tracking-wide">Account & Data Sync</h3>
          </div>
          <div className="p-6">
            {!user ? (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border border-primary/20 bg-primary/10/50 rounded-xl">
                <div>
                  <h4 className="font-semibold text-text-main mb-1">Sign in with Google</h4>
                  <p className="text-sm text-text-muted text-opacity-90 mb-0">Sign in to back up your progress to the cloud and access it on other devices.</p>
                </div>
                <button
                  onClick={login}
                  className="w-full sm:w-auto px-5 py-2.5 bg-primary hover:bg-primary-hover text-primary-fg font-semibold rounded-lg shadow-sm transition-colors shrink-0"
                >
                  Sign In
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    {user.photoURL ? (
                      <img src={user.photoURL} alt={user.displayName || 'User'} className="w-12 h-12 rounded-full border-2 border-white shadow-sm" />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-primary-fg font-bold text-lg shadow-sm">
                        {user.email?.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <h4 className="font-bold text-text-main">{user.displayName || 'Google User'}</h4>
                      <p className="text-sm text-text-muted">{user.email}</p>
                    </div>
                  </div>
                  <button
                    onClick={logout}
                    className="px-4 py-2 border border-border hover:bg-page text-text-muted text-opacity-90 font-semibold rounded-lg transition-colors"
                  >
                    Sign Out
                  </button>
                </div>

                <div className="pt-6 border-t border-border border-opacity-50">
                  <label className="text-xs font-bold text-text-main text-opacity-90 uppercase tracking-wide block mb-3">Save Data To</label>
                  <p className="text-sm text-text-muted mb-4">Choose where your settings, metrics, and saved cases are stored.</p>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <button
                      onClick={() => setSyncPref('local')}
                      className={`p-4 text-left border-2 rounded-xl transition-all ${syncPref === 'local' ? 'border-primary bg-primary/10/50' : 'border-border hover:border-sidebar-hover'}`}
                    >
                      <h5 className={`font-semibold mb-1 ${syncPref === 'local' ? 'text-primary' : 'text-text-main text-opacity-90'}`}>Local Only</h5>
                      <p className="text-xs text-text-muted">Data stays on this device.</p>
                    </button>
                    <button
                      onClick={() => setSyncPref('cloud')}
                      className={`p-4 text-left border-2 rounded-xl transition-all ${syncPref === 'cloud' ? 'border-primary bg-primary/10/50' : 'border-border hover:border-sidebar-hover'}`}
                    >
                      <h5 className={`font-semibold mb-1 ${syncPref === 'cloud' ? 'text-primary' : 'text-text-main text-opacity-90'}`}>Cloud Only</h5>
                      <p className="text-xs text-text-muted">Data goes straight to Firebase.</p>
                    </button>
                    <button
                      onClick={() => setSyncPref('both')}
                      className={`p-4 text-left border-2 rounded-xl transition-all ${syncPref === 'both' ? 'border-primary bg-primary/10/50' : 'border-border hover:border-sidebar-hover'}`}
                    >
                      <h5 className={`font-semibold mb-1 ${syncPref === 'both' ? 'text-primary' : 'text-text-main text-opacity-90'}`}>Both Local & Cloud</h5>
                      <p className="text-xs text-text-muted">Save to cloud + local backup.</p>
                    </button>
                  </div>
                  
                  <div className="mt-6 pt-6 border-t border-border border-opacity-50">
                    <label className="text-xs font-bold text-text-main text-opacity-90 uppercase tracking-wide block mb-3">Sync Strategy</label>
                    <p className="text-sm text-text-muted mb-4">You can manually import your cloud data to your local device here.</p>
                    <button
                      onClick={syncCloudDataToLocal}
                      className="px-4 py-2 border border-border hover:bg-page text-text-main text-opacity-90 font-semibold rounded-lg transition-colors"
                    >
                      Sync Cloud to Local Storage
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Case Generation Settings */}
        <section className="bg-surface rounded-2xl shadow-sm border border-border overflow-hidden">
          <div className="p-5 border-b border-border border-opacity-50 bg-page flex items-center gap-3">
            <Brain className="w-5 h-5 text-primary" />
            <h3 className="text-base font-bold text-text-main uppercase tracking-wide">{t('caseGenerationSettings')}</h3>
          </div>
          <div className="p-6 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-text-main text-opacity-90 uppercase tracking-wide">{t('subspecialtyFocus')}</label>
                  <div className="group relative flex items-center">
                    <button
                      type="button"
                      onClick={() => setActiveTooltip(activeTooltip === 'sub' ? null : 'sub')}
                      onBlur={() => setTimeout(() => setActiveTooltip(null), 150)}
                      className="text-text-muted text-opacity-70 hover:text-text-muted text-opacity-90 transition-colors focus:outline-none"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                    <div className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 ${activeTooltip === 'sub' ? 'block' : 'hidden md:group-hover:block'} w-48 p-2 bg-sidebar-hover text-primary-fg text-[10px] uppercase tracking-wide rounded shadow-xl text-center z-10`}>
                      {t('guidesAI')}
                      <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                    </div>
                  </div>
                </div>
                <select 
                  value={caseConfig.subspecialty}
                  onChange={e => setCaseConfig({...caseConfig, subspecialty: e.target.value})}
                  className="w-full p-2.5 bg-page border border-border rounded-lg text-sm text-text-main outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                >
                  <option>Any</option>
                  <option>Heart Failure</option>
                  <option>Arrhythmia / Electrophysiology</option>
                  <option>Ischemic Heart Disease</option>
                  <option>Valvular Heart Disease</option>
                  <option>Preventive Cardiology</option>
                </select>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-text-main text-opacity-90 uppercase tracking-wide">{t('difficultyLevel')}</label>
                  <div className="group relative flex items-center">
                    <button
                      type="button"
                      onClick={() => setActiveTooltip(activeTooltip === 'diff' ? null : 'diff')}
                      onBlur={() => setTimeout(() => setActiveTooltip(null), 150)}
                      className="text-text-muted text-opacity-70 hover:text-text-muted text-opacity-90 transition-colors focus:outline-none"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>
                    <div className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 ${activeTooltip === 'diff' ? 'block' : 'hidden md:group-hover:block'} w-52 p-2 bg-sidebar-hover text-primary-fg text-[10px] uppercase tracking-wide rounded shadow-xl text-center z-10`}>
                      {t('determinesComplexity')}
                      <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                    </div>
                  </div>
                </div>
                <select 
                  value={caseConfig.difficulty}
                  onChange={e => setCaseConfig({...caseConfig, difficulty: e.target.value})}
                  className="w-full p-2.5 bg-page border border-border rounded-lg text-sm text-text-main outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                >
                  <option>Junior Resident</option>
                  <option>Senior Resident</option>
                  <option>Cardiology Fellow</option>
                  <option>Attending / Board Certified</option>
                </select>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-text-main text-opacity-90 uppercase tracking-wide">Guideline Focus (Optional)</label>
                <div className="group relative flex items-center">
                  <button
                    type="button"
                    onClick={() => setActiveTooltip(activeTooltip === 'guide' ? null : 'guide')}
                    onBlur={() => setTimeout(() => setActiveTooltip(null), 150)}
                    className="text-text-muted text-opacity-70 hover:text-text-muted text-opacity-90 transition-colors focus:outline-none"
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                  <div className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 ${activeTooltip === 'guide' ? 'block' : 'hidden md:group-hover:block'} w-56 p-2 bg-sidebar-hover text-primary-fg text-[10px] uppercase tracking-wide rounded shadow-xl text-center z-10`}>
                    Specify a particular guideline (e.g., '2023 ESC Heart Failure') to test your knowledge on recent updates.
                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
                  </div>
                </div>
              </div>
              <input 
                type="text"
                placeholder="e.g., ESC 2023 Heart Failure..."
                value={caseConfig.guidelineFocus}
                onChange={e => setCaseConfig({...caseConfig, guidelineFocus: e.target.value})}
                className="w-full p-2.5 bg-page border border-border rounded-lg text-sm text-text-main outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
              />
            </div>
          </div>
        </section>

        {/* Study Reminder & App Settings */}
        <section className="bg-surface rounded-2xl shadow-sm border border-border overflow-hidden">
          <div className="p-5 border-b border-border border-opacity-50 bg-page flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-primary" />
            <h3 className="text-base font-bold text-text-main uppercase tracking-wide">App & Reminder Settings</h3>
          </div>
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              
              <div className="flex flex-col gap-2 p-4 bg-page rounded-xl border border-border border-opacity-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-text-main text-opacity-90">
                    <Bell className="w-4 h-4 text-success" />
                    <span className="text-sm font-semibold">Web Push</span>
                  </div>
                  <button 
                    onClick={handlePushToggle}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors ${pushEnabled ? 'bg-emerald-500' : 'bg-sidebar-hover'}`}
                  >
                    <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-surface shadow ring-0 transition duration-200 ease-in-out ${pushEnabled ? 'translate-x-2' : '-translate-x-2'}`} />
                  </button>
                </div>
                <p className="text-xs text-text-muted">Get notified for spaced repetition</p>
              </div>

              <div className="flex flex-col gap-2 p-4 bg-page rounded-xl border border-border border-opacity-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-text-main text-opacity-90">
                    <Mail className="w-4 h-4 text-primary" />
                    <span className="text-sm font-semibold">Email</span>
                  </div>
                  <button 
                    onClick={handleEmailToggle}
                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors ${emailEnabled ? 'bg-primary/100' : 'bg-sidebar-hover'}`}
                  >
                    <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-surface shadow ring-0 transition duration-200 ease-in-out ${emailEnabled ? 'translate-x-2' : '-translate-x-2'}`} />
                  </button>
                </div>
                <p className="text-xs text-text-muted">Receive daily digest of pending topics</p>
              </div>

              <div className="flex flex-col gap-2 p-4 bg-page rounded-xl border border-border border-opacity-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-text-main text-opacity-90">
                    <Smartphone className="w-4 h-4 text-primary" />
                    <span className="text-sm font-semibold">Install App</span>
                  </div>
                  <button 
                    onClick={handleInstallClick}
                    disabled={!deferredPrompt}
                    className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors ${deferredPrompt ? 'bg-purple-100 text-primary-hover hover:bg-purple-200' : 'bg-page text-text-muted text-opacity-70 cursor-not-allowed'}`}
                  >
                    {deferredPrompt ? 'Install' : 'Installed'}
                  </button>
                </div>
                <p className="text-xs text-text-muted">Install to home screen for quick access</p>
              </div>

            </div>
          </div>
        </section>

        {/* Theme Selection */}
        <section className="bg-surface rounded-2xl shadow-sm border border-border overflow-hidden">
          <div className="p-5 border-b border-border border-opacity-50 bg-page flex items-center gap-3">
            <Palette className="w-5 h-5 text-primary" />
            <h3 className="text-base font-bold text-text-main uppercase tracking-wide">Theme Preferences</h3>
          </div>
          <div className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button 
                onClick={() => setTheme('light')}
                className={`flex-1 py-3 px-4 rounded-xl border-2 transition-all font-semibold flex items-center justify-center gap-2 ${theme === 'light' ? 'border-primary bg-primary/10 text-primary-hover' : 'border-border hover:border-sidebar-hover text-text-muted text-opacity-90'}`}
              >
                Light
              </button>
              <button 
                onClick={() => setTheme('dark')}
                className={`flex-1 py-3 px-4 rounded-xl border-2 transition-all font-semibold flex items-center justify-center gap-2 ${theme === 'dark' ? 'border-primary bg-primary/10 text-primary-hover' : 'border-border hover:border-sidebar-hover text-text-muted text-opacity-90'}`}
              >
                Dark
              </button>
              <button 
                onClick={() => setTheme('high-contrast')}
                className={`flex-1 py-3 px-4 rounded-xl border-2 transition-all font-semibold flex items-center justify-center gap-2 ${theme === 'high-contrast' ? 'border-primary bg-primary/10 text-primary-hover' : 'border-border hover:border-sidebar-hover text-text-muted text-opacity-90'}`}
              >
                High Contrast
              </button>
            </div>
          </div>
        </section>

        {/* Language Selection */}
        <section className="bg-surface rounded-2xl shadow-sm border border-border overflow-hidden">
          <div className="p-5 border-b border-border border-opacity-50 bg-page flex items-center gap-3">
            <Globe className="w-5 h-5 text-primary" />
            <h3 className="text-base font-bold text-text-main uppercase tracking-wide">Language Preferences</h3>
          </div>
          <div className="p-6">
            <div className="flex gap-4">
              <button 
                onClick={() => setLanguage('en')}
                className={`flex-1 py-3 px-4 rounded-xl border-2 transition-all font-semibold flex items-center justify-center gap-2 ${language === 'en' ? 'border-primary bg-primary/10 text-primary-hover' : 'border-border hover:border-sidebar-hover text-text-muted text-opacity-90'}`}
              >
                English
              </button>
              <button 
                onClick={() => setLanguage('ar')}
                className={`flex-1 py-3 px-4 rounded-xl border-2 transition-all font-semibold flex items-center justify-center gap-2 font-arabic ${language === 'ar' ? 'border-primary bg-primary/10 text-primary-hover' : 'border-border hover:border-sidebar-hover text-text-muted text-opacity-90'}`}
              >
                العربية
              </button>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
