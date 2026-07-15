import React, { useState, useEffect, useRef } from 'react';
import { 
  CheckSquare, 
  Square, 
  Users, 
  User as UserIcon, 
  FileSpreadsheet, 
  RefreshCw, 
  LogOut, 
  Search, 
  CheckCircle2, 
  AlertTriangle, 
  Info, 
  ChevronRight, 
  ChevronDown,
  Compass, 
  Tent, 
  Map, 
  Phone, 
  HelpCircle,
  TrendingUp,
  Award,
  Check,
  RotateCcw,
  Sparkles,
  Share2,
  Copy
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { User } from 'firebase/auth';
import { 
  initAuth, 
  googleSignIn, 
  logout, 
  setAccessToken,
  getAccessToken 
} from './lib/firebase';
import { 
  searchSpreadsheet, 
  createSpreadsheet, 
  fetchSpreadsheetData, 
  saveSpreadsheetData,
  fetchFromWebApp,
  saveToWebApp
} from './lib/sheets';
import { 
  IndividualItem, 
  IndividualChecklist, 
  GroupItem, 
  MemberName, 
  MEMBERS, 
  INDIVIDUAL_ITEMS, 
  INITIAL_GROUP_ITEMS 
} from './types';
import { GOOGLE_APPS_SCRIPT_CODE } from './lib/appsScriptCode';

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  // Sheets state
  const [spreadsheetId, setSpreadsheetId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const sharedSheetId = params.get('sheetId');
      if (sharedSheetId) {
        localStorage.setItem('kembara_spreadsheet_id', sharedSheetId);
        return sharedSheetId;
      }
    }
    return localStorage.getItem('kembara_spreadsheet_id');
  });
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'synced' | 'error'>('idle');
  const [lastSynced, setLastSynced] = useState<string | null>(() => {
    return localStorage.getItem('kembara_last_synced');
  });
  const [syncErrorMsg, setSyncErrorMsg] = useState<string | null>(null);
  const [webAppUrl, setWebAppUrl] = useState<string>(() => {
    let sharedBridge: string | null = null;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      sharedBridge = params.get('bridge') || params.get('webAppUrl');
      if (sharedBridge) {
        localStorage.setItem('kembara_web_app_url', sharedBridge);
      }
    }

    const saved = localStorage.getItem('kembara_web_app_url');
    const targetUrl = 'https://script.google.com/macros/s/AKfycby9pHrnHeXk_E9cEDLHGddI0l2d3baNE5HmYUmaqRzXcZ8NKYQVtmL2iCCoIYZu9LgD/exec';
    
    if (sharedBridge) {
      return sharedBridge;
    }

    // If there is no saved URL, initialize with the default shared target URL.
    // Otherwise, respect and return the user's custom saved URL.
    if (saved === null) {
      localStorage.setItem('kembara_web_app_url', targetUrl);
      return targetUrl;
    }
    return saved;
  });
  const [hasInitialized, setHasInitialized] = useState(false);

  // Clean up URL query parameters on mount if they were loaded
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('bridge') || params.get('webAppUrl') || params.get('sheetId')) {
        try {
          const newUrl = window.location.protocol + '//' + window.location.host + window.location.pathname;
          window.history.replaceState({ path: newUrl }, '', newUrl);
        } catch (e) {
          console.error('Failed to clean up URL parameters:', e);
        }
      }
    }
  }, []);

  // App data state
  const [checklists, setChecklists] = useState<IndividualChecklist[]>(() => {
    const saved = localStorage.getItem('kembara_individual_checklists');
    return saved ? JSON.parse(saved) : [];
  });
  const [groupItems, setGroupItems] = useState<GroupItem[]>(() => {
    const saved = localStorage.getItem('kembara_group_items');
    return saved ? JSON.parse(saved) : INITIAL_GROUP_ITEMS;
  });

  // UI state
  const [activeTab, setActiveTab] = useState<'dashboard' | 'regu' | 'individu'>('dashboard');
  const [selectedMember, setSelectedMember] = useState<MemberName>('Rovi');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | 'Pokok' | 'Sekunder'>('Semua');
  const [showTechGuide, setShowTechGuide] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [syncChoicePending, setSyncChoicePending] = useState(false);
  const [tempCloudChecklists, setTempCloudChecklists] = useState<IndividualChecklist[]>([]);
  const [tempCloudGroup, setTempCloudGroup] = useState<GroupItem[]>([]);
  const [copiedScript, setCopiedScript] = useState(false);
  const [showAppsScriptConfig, setShowAppsScriptConfig] = useState<boolean>(() => {
    return localStorage.getItem('kembara_show_apps_script_config') === 'true';
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [fetchTrigger, setFetchTrigger] = useState(0);

  // Timer for debounced sync
  const syncTimerRef = useRef<NodeJS.Timeout | null>(null);

  // 1. Listen for Auth State Changes
  useEffect(() => {
    const unsubscribe = initAuth(
      (currentUser, cachedToken) => {
        setUser(currentUser);
        setToken(cachedToken);
        setNeedsAuth(false);
      },
      () => {
        // Not authenticated
        setUser(null);
        setToken(null);
        // Note: we don't force login, we allow beautiful offline operation
      }
    );
    return () => unsubscribe();
  }, []);

  // 2. Persist Local Changes to LocalStorage
  useEffect(() => {
    localStorage.setItem('kembara_individual_checklists', JSON.stringify(checklists));
  }, [checklists]);

  useEffect(() => {
    localStorage.setItem('kembara_group_items', JSON.stringify(groupItems));
  }, [groupItems]);

  // 2.5 Initial Load from Apps Script Web App (Directly & Automatically Connected)
  useEffect(() => {
    let active = true;
    const loadInitialData = async () => {
      if (!webAppUrl) {
        setHasInitialized(true);
        return;
      }
      setSyncStatus('saving');
      try {
        const data = await fetchFromWebApp(webAppUrl);
        if (!active) return;
        if (data) {
          if (data.checklists.length > 0 || data.groupItems.length > 0) {
            setChecklists(data.checklists);
            setGroupItems(data.groupItems);
            const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            setLastSynced(nowStr);
            localStorage.setItem('kembara_last_synced', nowStr);
            setSyncStatus('synced');
            setSyncErrorMsg(null);
          } else {
            setSyncStatus('idle');
          }
        } else {
          setSyncStatus('error');
          setSyncErrorMsg('Gagal terhubung otomatis ke jembatan Apps Script.');
        }
      } catch (err) {
        console.error('Initial load from web app failed:', err);
        if (active) {
          setSyncStatus('error');
        }
      } finally {
        if (active) {
          setHasInitialized(true);
        }
      }
    };
    
    loadInitialData();
    return () => {
      active = false;
    };
  }, [webAppUrl, fetchTrigger]);

  // 3. Automated Google Sheet Sync when checklists/groupItems change (Debounced)
  useEffect(() => {
    if (!hasInitialized) return; // Prevent overwriting on initial mount before fetch completes

    // If we have a webAppUrl, we sync to it!
    if (webAppUrl) {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);

      setSyncStatus('saving');
      syncTimerRef.current = setTimeout(async () => {
        try {
          const success = await saveToWebApp(webAppUrl, checklists, groupItems);
          if (success) {
            const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            setLastSynced(nowStr);
            localStorage.setItem('kembara_last_synced', nowStr);
            setSyncStatus('synced');
            setSyncErrorMsg(null);
          } else {
            setSyncStatus('error');
            setSyncErrorMsg('Gagal menyinkronkan data via Apps Script.');
          }
        } catch (err) {
          console.error('Apps Script save error:', err);
          setSyncStatus('error');
        }
      }, 1000); // 1s debounce for faster real-time sync

      return () => {
        if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      };
    }

    // Fallback: Standard Google REST API if no webAppUrl but user is authenticated
    if (!user || !token || !spreadsheetId) return;

    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);

    setSyncStatus('saving');
    syncTimerRef.current = setTimeout(async () => {
      try {
        await saveSpreadsheetData(token, spreadsheetId, checklists, groupItems);
        const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLastSynced(nowStr);
        localStorage.setItem('kembara_last_synced', nowStr);
        setSyncStatus('synced');
        setSyncErrorMsg(null);
      } catch (err: any) {
        console.error('Debounced save error:', err);
        setSyncStatus('error');
        setSyncErrorMsg('Gagal menyinkronkan perubahan otomatis.');
        
        // If token might be expired, check or handle
        if (err.message && err.message.includes('401')) {
          handleTokenExpiration();
        }
      }
    }, 1000); // 1s debounce for faster real-time sync

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [checklists, groupItems, user, token, spreadsheetId, webAppUrl, hasInitialized]);

  // 3b. Real-time Background Polling (Every 10 seconds)
  // Automatically fetches latest spreadsheet changes from Google Sheets to the Dashboard
  useEffect(() => {
    if (!hasInitialized || syncChoicePending) return;

    const interval = setInterval(async () => {
      // Avoid fetching while saving or when an edit was recently made locally and is pending sync
      if (syncStatus === 'saving') return;

      // 1. Try Web App first if configured
      if (webAppUrl) {
        try {
          const cloudData = await fetchFromWebApp(webAppUrl);
          if (cloudData && (cloudData.checklists.length > 0 || cloudData.groupItems.length > 0)) {
            const localChecklistsStr = JSON.stringify(checklists);
            const cloudChecklistsStr = JSON.stringify(cloudData.checklists);
            const localGroupStr = JSON.stringify(groupItems);
            const cloudGroupStr = JSON.stringify(cloudData.groupItems);

            // Only update if they differ to avoid endless state update loops
            if (localChecklistsStr !== cloudChecklistsStr || localGroupStr !== cloudGroupStr) {
              setChecklists(cloudData.checklists);
              setGroupItems(cloudData.groupItems);
              const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
              setLastSynced(nowStr);
              setSyncStatus('synced');
              setSyncErrorMsg(null);
            }
          }
        } catch (err) {
          console.error('Background polling via Web App failed:', err);
        }
        return;
      }

      // 2. Fallback: REST API
      if (!user || !token || !spreadsheetId) return;

      try {
        const cloudData = await fetchSpreadsheetData(token, spreadsheetId);
        if (cloudData.checklists.length > 0 || cloudData.groupItems.length > 0) {
          const localChecklistsStr = JSON.stringify(checklists);
          const cloudChecklistsStr = JSON.stringify(cloudData.checklists);
          const localGroupStr = JSON.stringify(groupItems);
          const cloudGroupStr = JSON.stringify(cloudData.groupItems);

          // Only update if they differ to avoid endless state update loops
          if (localChecklistsStr !== cloudChecklistsStr || localGroupStr !== cloudGroupStr) {
            setChecklists(cloudData.checklists);
            setGroupItems(cloudData.groupItems);
            const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            setLastSynced(nowStr);
            setSyncStatus('synced');
            setSyncErrorMsg(null);
          }
        }
      } catch (err: any) {
        console.error('Real-time polling error:', err);
        if (err.message && err.message.includes('401')) {
          handleTokenExpiration();
        }
      }
    }, 10000); // Check every 10 seconds for real-time synchronization

    return () => clearInterval(interval);
  }, [user, token, spreadsheetId, checklists, groupItems, syncChoicePending, syncStatus, webAppUrl, hasInitialized]);

  const handleTokenExpiration = () => {
    setToken(null);
    setUser(null);
    setSyncStatus('error');
    setSyncErrorMsg('Sesi Google Sheets Anda telah berakhir. Silakan login kembali.');
  };

  // 4. Manual Sync / Initialize Sync Flow
  const triggerManualSync = async (forceToken?: string) => {
    const activeToken = forceToken || token;
    if (!user || !activeToken) {
      alert('Silakan masuk dengan Google terlebih dahulu.');
      return;
    }

    setSyncStatus('saving');
    try {
      // Find or create spreadsheet
      let sheetId = await searchSpreadsheet(activeToken);
      if (!sheetId) {
        setSyncStatus('saving');
        sheetId = await createSpreadsheet(activeToken);
      }

      setSpreadsheetId(sheetId);
      localStorage.setItem('kembara_spreadsheet_id', sheetId);

      // Fetch cloud data to see if we should download or merge
      const cloudData = await fetchSpreadsheetData(activeToken, sheetId);
      
      // If cloud has zero data (new spreadsheet), we just upload our local data directly
      if (cloudData.checklists.length === 0 && cloudData.groupItems.length === 0) {
        await saveSpreadsheetData(activeToken, sheetId, checklists, groupItems);
        const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setLastSynced(nowStr);
        localStorage.setItem('kembara_last_synced', nowStr);
        setSyncStatus('synced');
        setSyncErrorMsg(null);
      } else {
        // Cloud has existing data! Show a Modal option to the user to choose download vs upload
        setTempCloudChecklists(cloudData.checklists);
        setTempCloudGroup(cloudData.groupItems);
        setSyncChoicePending(true);
        setShowSyncModal(true);
      }
    } catch (err: any) {
      console.error('Manual sync error:', err);
      setSyncStatus('error');
      setSyncErrorMsg(err.message || 'Gagal terhubung ke Google Sheets.');
    }
  };

  const resolveSyncChoice = async (choice: 'cloud' | 'local') => {
    setShowSyncModal(false);
    setSyncChoicePending(false);

    if (!token || !spreadsheetId) return;

    setSyncStatus('saving');
    try {
      if (choice === 'cloud') {
        // Download from Cloud, replace local
        setChecklists(tempCloudChecklists);
        setGroupItems(tempCloudGroup);
        setSyncStatus('synced');
      } else {
        // Upload local to Cloud
        await saveSpreadsheetData(token, spreadsheetId, checklists, groupItems);
        setSyncStatus('synced');
      }
      const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLastSynced(nowStr);
      localStorage.setItem('kembara_last_synced', nowStr);
      setSyncErrorMsg(null);
    } catch (err: any) {
      console.error('Resolve sync error:', err);
      setSyncStatus('error');
      setSyncErrorMsg('Gagal memproses sinkronisasi.');
    }
  };

  // Google Sign In handler
  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setNeedsAuth(false);
        // Automatically start the sync/setup process with the new token
        await triggerManualSync(result.accessToken);
      }
    } catch (err) {
      console.error('Login failed:', err);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    if (window.confirm('Apakah Anda yakin ingin keluar dan memutuskan tautan Google Sheets? Data lokal tetap tersimpan.')) {
      await logout();
      setUser(null);
      setToken(null);
      setSpreadsheetId(null);
      setLastSynced(null);
      localStorage.removeItem('kembara_spreadsheet_id');
      localStorage.removeItem('kembara_last_synced');
      setSyncStatus('idle');
    }
  };

  // Reset local state to default
  const handleResetData = () => {
    if (window.confirm('⚠️ PERINGATAN: Ini akan mereset semua checklist individu dan regu di browser Anda kembali ke awal. Jika tersinkronisasi, perubahan ini juga akan diunggah ke Google Sheets. Lanjutkan?')) {
      setChecklists([]);
      setGroupItems(INITIAL_GROUP_ITEMS);
      localStorage.removeItem('kembara_individual_checklists');
      localStorage.removeItem('kembara_group_items');
      setSyncStatus('idle');
      alert('Data berhasil di-reset.');
    }
  };

  // 5. Individual Checklist Helpers
  const isItemChecked = (memberName: string, itemId: string) => {
    return checklists.some(c => c.memberName === memberName && c.itemId === itemId && c.checked);
  };

  const toggleIndividualItem = (memberName: string, itemId: string) => {
    setChecklists(prev => {
      const exists = prev.some(c => c.memberName === memberName && c.itemId === itemId);
      if (exists) {
        return prev.map(c => {
          if (c.memberName === memberName && c.itemId === itemId) {
            return { ...c, checked: !c.checked };
          }
          return c;
        });
      } else {
        return [...prev, { memberName, itemId, checked: true }];
      }
    });
  };

  // Member-specific progress calculation
  const getMemberProgress = (memberName: string) => {
    const checkedCount = INDIVIDUAL_ITEMS.filter(item => isItemChecked(memberName, item.id)).length;
    const totalCount = INDIVIDUAL_ITEMS.length;
    const percent = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;
    return { checkedCount, totalCount, percent };
  };

  // Group regu progress calculation
  const getGroupProgress = () => {
    const readyCount = groupItems.filter(item => item.status === 'Sudah Siap').length;
    const totalCount = groupItems.length;
    const percent = totalCount > 0 ? Math.round((readyCount / totalCount) * 100) : 0;
    return { readyCount, totalCount, percent };
  };

  // Overall readiness index (combined group + average individuals)
  const getOverallReadiness = () => {
    const groupPercent = getGroupProgress().percent;
    const membersPercentSum = MEMBERS.reduce((sum, member) => sum + getMemberProgress(member).percent, 0);
    const averageMemberPercent = Math.round(membersPercentSum / MEMBERS.length);
    
    // Weighted overall readiness: 40% group readiness, 60% average individual readiness
    return Math.round((groupPercent * 0.4) + (averageMemberPercent * 0.6));
  };

  // Individual Subcategory checklist count helper
  const getSubcategoryProgress = (memberName: string, subCategory: string) => {
    const items = INDIVIDUAL_ITEMS.filter(i => i.subCategory === subCategory);
    const checked = items.filter(i => isItemChecked(memberName, i.id)).length;
    const percent = items.length > 0 ? Math.round((checked / items.length) * 100) : 0;
    return { checked, total: items.length, percent };
  };

  // Filter individual items list
  const filteredIndividualItems = INDIVIDUAL_ITEMS.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (item.subCategory && item.subCategory.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = categoryFilter === 'Semua' || item.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const handleCopyScript = () => {
    navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  };

  if (!hasInitialized) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 relative overflow-hidden">
        {/* Background ambient glows */}
        <div className="absolute right-0 top-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute left-0 bottom-0 w-96 h-96 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none"></div>
        
        <div className="text-center space-y-6 max-w-sm relative z-10">
          <div className="relative inline-flex">
            <div className="p-5 bg-slate-900 border border-slate-800/80 text-indigo-400 rounded-3xl shadow-2xl relative">
              <Compass className="h-10 w-10 animate-spin text-indigo-400" style={{ animationDuration: '6s' }} />
            </div>
            {/* Pulsing indicator dots */}
            <span className="absolute -top-1 -right-1 flex h-4 w-4">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-4 w-4 bg-indigo-500"></span>
            </span>
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-bold font-display text-white tracking-wide uppercase">
              KEMBARA MONITORING
            </h2>
            <p className="text-xs text-slate-400 font-medium leading-relaxed">
              Menyelaraskan data secara real-time dari Google Sheets. Mohon tunggu sebentar...
            </p>
          </div>

          {/* Clean progress line */}
          <div className="w-48 mx-auto bg-slate-900 h-1.5 rounded-full overflow-hidden border border-slate-800/80">
            <div className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 w-full animate-pulse rounded-full"></div>
          </div>
          
          <p className="text-[9px] font-mono text-slate-500 uppercase tracking-widest">
            GROUP CM3105 • READYNESS SYSTEM
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans antialiased pb-20">
      
      {/* 1. Header Hero Panel */}
      <header className="bg-slate-900 text-white border-b border-slate-700 shadow-md shrink-0">
        <div className="max-w-7xl mx-auto px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            
            {/* Logo and Titles */}
            <div className="flex items-center gap-3">
              <div className="p-3 bg-indigo-600 rounded-xl border border-indigo-500/30 text-white shadow-md">
                <Compass className="h-8 w-8 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] sm:text-xs font-bold px-2.5 py-0.5 rounded-full tracking-wider uppercase font-display">
                    Varian Leadership
                  </span>
                  <span className="bg-slate-800 text-slate-300 border border-slate-700 text-[10px] sm:text-xs font-semibold px-2.5 py-0.5 rounded-full font-mono">
                    Group CM3105
                  </span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-display mt-1 text-white uppercase tracking-wide">
                  KEMBARA Monitoring
                </h1>
                <p className="text-slate-400 text-xs sm:text-sm mt-0.5 font-medium">
                  Group CM3105 • Kemah Bela Negara Readiness
                </p>
              </div>
            </div>

          </div>
        </div>
      </header>

      {/* Sync Status Alert Info Bar */}
      {syncErrorMsg && (
        <div className="bg-rose-50 border-b border-rose-200 text-rose-800 text-xs py-2.5 px-4 flex justify-between items-center max-w-7xl mx-auto mt-2 rounded-lg shadow-sm">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0" />
            <p className="font-medium">{syncErrorMsg}</p>
          </div>
          <button 
            onClick={() => {
              setSyncStatus('saving');
              setFetchTrigger(prev => prev + 1);
            }}
            className="text-rose-600 hover:text-rose-800 font-semibold underline flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3 animate-spin" />
            Coba Hubungkan Lagi
          </button>
        </div>
      )}

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
        
        {/* 2. Top-Level View Tabs and Actions */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 pb-4 mb-6">
          
          <div className="flex bg-slate-200/80 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                activeTab === 'dashboard' 
                  ? 'bg-white text-indigo-700 shadow-sm' 
                  : 'text-slate-600 hover:text-indigo-600 hover:bg-white/30'
              }`}
            >
              <TrendingUp className="h-4 w-4" />
              Dashboard Kelompok
            </button>
            <button
              onClick={() => setActiveTab('regu')}
              className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                activeTab === 'regu' 
                  ? 'bg-white text-indigo-700 shadow-sm' 
                  : 'text-slate-600 hover:text-indigo-600 hover:bg-white/30'
              }`}
            >
              <Tent className="h-4 w-4" />
              Perlengkapan Regu
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full transition-colors ${
                activeTab === 'regu' ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-300 text-slate-700'
              }`}>
                {groupItems.filter(i => i.status === 'Sudah Siap').length}/{groupItems.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab('individu')}
              className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                activeTab === 'individu' 
                  ? 'bg-white text-indigo-700 shadow-sm' 
                  : 'text-slate-600 hover:text-indigo-600 hover:bg-white/30'
              }`}
            >
              <UserIcon className="h-4 w-4" />
              Persiapan Individu
            </button>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              onClick={() => setShowTechGuide(true)}
              className="flex items-center gap-1.5 text-slate-600 hover:text-indigo-700 hover:border-indigo-200 bg-white hover:bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 shadow-sm transition-all text-xs cursor-pointer font-medium"
            >
              <Info className="h-4 w-4 text-indigo-600" />
              Petunjuk Teknis PDF
            </button>

            <button
              onClick={handleResetData}
              className="flex items-center gap-1 text-slate-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-xl border border-slate-200 hover:border-red-200 transition-all bg-white shadow-sm cursor-pointer"
              title="Reset Semua Data"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

        </div>

        {/* 3. Tab Contents with AnimatePresence */}
        <AnimatePresence mode="wait">
          
          {/* DASHBOARD TAB */}
          {activeTab === 'dashboard' && (
            <motion.div
              key="dashboard-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              
              {/* Overall Group Progress Jumbotron */}
              <div className="bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950 text-slate-100 rounded-3xl p-6 sm:p-8 relative overflow-hidden shadow-xl border border-indigo-500/20">
                
                {/* Background decorative elements */}
                <div className="absolute right-0 top-0 w-80 h-80 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none"></div>
                <div className="absolute left-1/3 bottom-0 w-64 h-64 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none"></div>

                <div className="relative flex flex-col lg:flex-row items-center justify-between gap-8">
                  <div className="space-y-4 text-center lg:text-left flex-1">
                    <div className="flex flex-wrap justify-center lg:justify-start items-center gap-2">
                      <div className="inline-flex items-center gap-1.5 bg-indigo-900/40 border border-indigo-800 px-3 py-1 rounded-full text-indigo-300 text-xs font-semibold">
                        <Sparkles className="h-3.5 w-3.5 text-amber-400 animate-spin" />
                        Status Kesiapan Regu CM3105
                      </div>
                      <div className="inline-flex items-center gap-1.5 bg-rose-950/40 border border-rose-900/60 px-3 py-1 rounded-full text-rose-300 text-xs font-bold font-mono tracking-wider shadow-sm">
                        🚨 T-MINUS 3 HARI
                      </div>
                    </div>
                    
                    <h2 className="text-3xl sm:text-4.5xl font-extrabold font-display leading-tight tracking-tight text-white">
                      Kesiapan Tempur <br className="hidden sm:inline" />
                      KEMBARA <span className="bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">Varian Leadership</span>
                    </h2>
                    
                    <p className="text-slate-300 text-sm max-w-xl font-medium leading-relaxed">
                      Berikut adalah ringkasan kesiapan perlengkapan pokok dan sekunder untuk 6 personel regu serta peralatan regu bersama. Pastikan semua perlengkapan terchecklist 100% sebelum hari keberangkatan!
                    </p>
                    
                    <div className="flex flex-wrap justify-center lg:justify-start gap-3 text-xs font-semibold pt-1">
                      <div className="bg-slate-900/80 border border-slate-800 px-3 py-2 rounded-xl flex items-center gap-2 text-slate-300 shadow-sm">
                        <Users className="h-4 w-4 text-indigo-400" />
                        6 Anggota Kelompok
                      </div>
                      <div className="bg-slate-900/80 border border-slate-800 px-3 py-2 rounded-xl flex items-center gap-2 text-slate-300 shadow-sm">
                        <CheckSquare className="h-4 w-4 text-indigo-400" />
                        38 Perlengkapan Individu / Org
                      </div>
                      <div className="bg-slate-900/80 border border-slate-800 px-3 py-2 rounded-xl flex items-center gap-2 text-slate-300 shadow-sm">
                        <Tent className="h-4 w-4 text-indigo-400" />
                        11 Peralatan Regu Utama
                      </div>
                    </div>
                  </div>

                  {/* Readiness Circular Meter */}
                  <div className="flex flex-col items-center bg-slate-900/60 border border-slate-800/80 p-6 rounded-2xl shadow-inner min-w-[240px] border border-indigo-500/10">
                    <div className="relative flex items-center justify-center">
                      {/* Outer Ring */}
                      <svg className="w-36 h-36 transform -rotate-90">
                        <defs>
                          <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                            <feGaussianBlur stdDeviation="3" result="blur" />
                            <feComposite in="SourceGraphic" in2="blur" operator="over" />
                          </filter>
                        </defs>
                        <circle
                           cx="72"
                           cy="72"
                           r="60"
                           stroke="currentColor"
                           strokeWidth="8"
                           className="text-slate-800"
                           fill="transparent"
                        />
                        <circle
                           cx="72"
                           cy="72"
                           r="60"
                           stroke="currentColor"
                           strokeWidth="10"
                           className="text-indigo-500 transition-all duration-1000 ease-out"
                           strokeDasharray={2 * Math.PI * 60}
                           strokeDashoffset={2 * Math.PI * 60 * (1 - getOverallReadiness() / 100)}
                           strokeLinecap="round"
                           fill="transparent"
                           filter="url(#glow)"
                        />
                      </svg>
                      <div className="absolute flex flex-col items-center">
                        <span className="text-3.5xl font-extrabold text-white font-display">
                          {getOverallReadiness()}%
                        </span>
                        <span className="text-[10px] text-slate-400 font-bold tracking-widest uppercase mt-0.5">
                          Siap Tempur
                        </span>
                      </div>
                    </div>
                    
                    <div className="w-full mt-4 space-y-1.5 text-xs">
                      <div className="flex justify-between text-slate-400">
                        <span>Peralatan Regu:</span>
                        <span className="font-bold text-slate-200">{getGroupProgress().percent}%</span>
                      </div>
                      <div className="flex justify-between text-slate-400">
                        <span>Rata-rata Individu:</span>
                        <span className="font-bold text-slate-200">
                          {Math.round(MEMBERS.reduce((sum, member) => sum + getMemberProgress(member).percent, 0) / MEMBERS.length)}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

              </div>

              {/* 6 Members Progress Grid Card Selector */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 font-display flex items-center gap-2">
                  <Users className="h-4 w-4 text-indigo-600" />
                  Kesiapan Perlengkapan Anggota Regu (Klik untuk Detail)
                </h3>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
                  {MEMBERS.map((member, idx) => {
                    const progress = getMemberProgress(member);
                    const colorSchemes = [
                      { bg: 'bg-indigo-50 border-indigo-100 text-indigo-800', bar: 'bg-indigo-600', textBg: 'bg-indigo-100' },
                      { bg: 'bg-blue-50 border-blue-100 text-blue-800', bar: 'bg-blue-600', textBg: 'bg-blue-100' },
                      { bg: 'bg-violet-50 border-violet-100 text-violet-800', bar: 'bg-violet-600', textBg: 'bg-violet-100' },
                      { bg: 'bg-slate-50 border-slate-200 text-slate-800', bar: 'bg-slate-600', textBg: 'bg-slate-200' },
                      { bg: 'bg-sky-50 border-sky-100 text-sky-800', bar: 'bg-sky-600', textBg: 'bg-sky-100' },
                      { bg: 'bg-zinc-100 border-zinc-200 text-zinc-800', bar: 'bg-zinc-700', textBg: 'bg-zinc-200' }
                    ];
                    const scheme = colorSchemes[idx % colorSchemes.length];

                    return (
                      <div 
                        key={member}
                        onClick={() => {
                          setSelectedMember(member);
                          setActiveTab('individu');
                        }}
                        className={`p-4 bg-white hover:bg-indigo-50/25 border border-slate-200 hover:border-indigo-200 rounded-2xl shadow-sm transition-all duration-200 cursor-pointer flex flex-col justify-between group relative overflow-hidden`}
                      >
                        {/* Interactive glow effect */}
                        <div className="absolute right-0 top-0 w-20 h-20 bg-indigo-500/5 rounded-full blur-xl group-hover:bg-indigo-500/10 pointer-events-none transition-all"></div>

                        <div className="flex items-center gap-3">
                          {/* Member Initial Avatar */}
                          <div className={`h-10 w-10 rounded-full flex items-center justify-center font-bold text-sm ${scheme.textBg} ${scheme.bg.split(' ')[2]}`}>
                            {member.substring(0, 2)}
                          </div>
                          <div>
                            <h4 className="font-semibold text-slate-800 group-hover:text-indigo-950 transition-colors">
                              {member}
                            </h4>
                            <p className="text-[11px] text-slate-500 font-medium">
                              {progress.checkedCount} dari {progress.totalCount} item
                            </p>
                          </div>
                        </div>

                        {/* Progress Bar & percentage */}
                        <div className="mt-5 space-y-1.5">
                          <div className="flex justify-between items-center text-xs">
                            <span className="font-bold text-slate-700">{progress.percent}% Ready</span>
                            <ChevronRight className="h-3 w-3 text-slate-400 group-hover:translate-x-1 transition-transform" />
                          </div>
                          <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                            <div 
                              className={`h-full ${scheme.bar} rounded-full transition-all duration-500`}
                              style={{ width: `${progress.percent}%` }}
                            ></div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Group Equipment Summary Banner */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
                
                {/* Group Item Box */}
                <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm space-y-4 lg:col-span-2">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                      <div className="p-2 bg-indigo-50 text-indigo-700 rounded-lg">
                        <Tent className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-800 text-sm">Peralatan Regu Bersama</h4>
                        <p className="text-xs text-slate-500">Kebutuhan logistik kemah kelompok</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setActiveTab('regu')}
                      className="text-xs text-indigo-600 hover:text-indigo-800 hover:underline font-semibold flex items-center gap-0.5 cursor-pointer"
                    >
                      Kelola Peralatan Regu
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="w-full bg-slate-50 p-4 rounded-xl space-y-3 border border-slate-100">
                    <div className="flex justify-between items-center text-xs text-slate-600 font-semibold">
                      <span>Progres Kesiapan Tenda & Perlengkapan</span>
                      <span>{getGroupProgress().readyCount} dari {getGroupProgress().totalCount} Terpenuhi</span>
                    </div>
                    <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-indigo-600 rounded-full transition-all"
                        style={{ width: `${getGroupProgress().percent}%` }}
                      ></div>
                    </div>
                    
                    {/* Tiny summary list of regu items needing immediate attention */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 text-xs">
                      {groupItems.slice(0, 4).map(item => (
                        <div key={item.id} className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-100 shadow-sm">
                          <span className="truncate max-w-[150px] font-medium text-slate-700">{item.name}</span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            item.status === 'Sudah Siap' 
                              ? 'bg-emerald-100 text-emerald-800' 
                              : item.status === 'Sedang Disiapkan'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {item.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Important Contact and Rental details */}
                <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-indigo-950">
                      <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600">
                        <Phone className="h-5 w-5" />
                      </div>
                      <h4 className="font-bold text-sm">Informasi Penyewaan Tenda</h4>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed font-medium">
                      Panitia menyewakan tenda untuk regu. Jika kelompok kita membutuhkan sewa tenda tambahan, silakan hubungi kontak berikut:
                    </p>
                    <div className="bg-slate-50 border border-slate-200 p-3 rounded-xl flex items-center justify-between shadow-xs">
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Kusbiantoro</p>
                        <p className="text-xs font-bold text-slate-800">+62 857-7696-0436</p>
                      </div>
                      <a 
                        href="https://wa.me/6285776960436" 
                        target="_blank" 
                        rel="noreferrer"
                        className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-sm transition-all"
                      >
                        WhatsApp
                      </a>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-medium">
                    <span className="flex items-center gap-1">
                      <Award className="h-3.5 w-3.5 text-indigo-500" />
                      KEMBARA CM3105
                    </span>
                    <span>2026</span>
                  </div>
                </div>

              </div>

            </motion.div>
          )}

          {/* PERALATAN REGU TAB */}
          {activeTab === 'regu' && (
            <motion.div
              key="regu-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              
              <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/50">
                  <div>
                    <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                      <Tent className="h-5 w-5 text-indigo-600" />
                      Status Kesiapan Perlengkapan Regu Bersama
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">Semua item berikut wajib disiapkan oleh perwakilan penanggung jawab (PIC) kelompok</p>
                  </div>
                  <div className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-150 px-3 py-1.5 rounded-xl shadow-xs self-start sm:self-auto">
                    Progres: {groupItems.filter(i => i.status === 'Sudah Siap').length} / {groupItems.length} Siap
                  </div>
                </div>

                {/* Search Regu list */}
                <div className="p-4 border-b border-slate-100 bg-white">
                  <div className="relative max-w-md">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input 
                      type="text"
                      placeholder="Cari perlengkapan regu..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
                    />
                  </div>
                </div>

                {/* 1. Desktop Table View (hidden on mobile/tablet) */}
                <div className="hidden lg:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="py-4 px-5 text-xs font-bold text-slate-500 uppercase tracking-widest">Nama Barang</th>
                        <th className="py-4 px-4 text-xs font-bold text-slate-500 uppercase tracking-widest">Jumlah</th>
                        <th className="py-4 px-4 w-52 text-xs font-bold text-slate-500 uppercase tracking-widest">Status Kesiapan</th>
                        <th className="py-4 px-4 w-44 text-xs font-bold text-slate-500 uppercase tracking-widest">PIC Penanggung Jawab</th>
                        <th className="py-4 px-5 text-xs font-bold text-slate-500 uppercase tracking-widest">Catatan / Detail Tambahan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {groupItems
                        .filter(item => item.name.toLowerCase().includes(searchQuery.toLowerCase()))
                        .map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/40 transition-colors">
                            <td className="py-4 px-5">
                              <div className="font-semibold text-slate-800">{item.name}</div>
                            </td>
                            <td className="py-4 px-4 text-slate-500 font-mono text-xs">
                              {item.qty || 'Secukupnya'}
                            </td>
                            <td className="py-4 px-4">
                              <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200/60 w-fit">
                                <button
                                  onClick={() => {
                                    setGroupItems(prev => prev.map(g => g.id === item.id ? { ...g, status: 'Belum Siap' } : g));
                                  }}
                                  className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                                    item.status === 'Belum Siap'
                                      ? 'bg-rose-600 text-white shadow-sm'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  Belum
                                </button>
                                <button
                                  onClick={() => {
                                    setGroupItems(prev => prev.map(g => g.id === item.id ? { ...g, status: 'Sedang Disiapkan' } : g));
                                  }}
                                  className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                                    item.status === 'Sedang Disiapkan'
                                      ? 'bg-amber-500 text-white shadow-sm'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  Progres
                                </button>
                                <button
                                  onClick={() => {
                                    setGroupItems(prev => prev.map(g => g.id === item.id ? { ...g, status: 'Sudah Siap' } : g));
                                  }}
                                  className={`px-2.5 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
                                    item.status === 'Sudah Siap'
                                      ? 'bg-indigo-600 text-white shadow-sm'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  Siap
                                </button>
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <select
                                value={item.pic}
                                onChange={(e) => {
                                  const picVal = e.target.value;
                                  setGroupItems(prev => prev.map(g => g.id === item.id ? { ...g, pic: picVal } : g));
                                }}
                                className="w-full bg-white border border-slate-200 rounded-lg text-xs p-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer text-slate-700"
                              >
                                <option value="">-- Pilih PIC --</option>
                                {MEMBERS.map(m => (
                                  <option key={m} value={m}>{m}</option>
                                ))}
                              </select>
                            </td>
                            <td className="py-4 px-5">
                              <input 
                                type="text"
                                value={item.notes}
                                placeholder="Klik untuk tulis catatan..."
                                onChange={(e) => {
                                  const noteVal = e.target.value;
                                  setGroupItems(prev => prev.map(g => g.id === item.id ? { ...g, notes: noteVal } : g));
                                }}
                                className="w-full bg-transparent border-b border-transparent hover:border-slate-200 focus:border-indigo-500 text-xs py-1 px-1 focus:outline-none text-slate-600 placeholder-slate-300 italic"
                              />
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>

                {/* 2. Mobile & Tablet Card Layout (hidden on large desktop) */}
                <div className="block lg:hidden divide-y divide-slate-100 bg-white">
                  {groupItems
                    .filter(item => item.name.toLowerCase().includes(searchQuery.toLowerCase()))
                    .map((item) => (
                      <div key={item.id} className="p-4 space-y-4 hover:bg-slate-50/20 transition-all">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-0.5">
                            <span className="text-[9px] font-mono font-bold text-slate-400 bg-slate-100/80 px-1.5 py-0.5 rounded uppercase">ID: {item.id}</span>
                            <div className="font-bold text-slate-800 text-sm">{item.name}</div>
                            <div className="text-[11px] text-slate-500">Jumlah: <span className="font-mono font-bold text-slate-700">{item.qty || 'Secukupnya'}</span></div>
                          </div>
                          
                          {/* Active PIC Badge */}
                          {item.pic && (
                            <span className="bg-indigo-50 border border-indigo-100 text-indigo-700 font-extrabold px-2.5 py-1 rounded-full text-[10px] shrink-0">
                              PIC: {item.pic}
                            </span>
                          )}
                        </div>

                        {/* Interactive Status Segmented Button */}
                        <div className="space-y-1">
                          <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Status Kesiapan</label>
                          <div className="flex bg-slate-100 p-0.5 rounded-xl border border-slate-200/60 w-full shadow-xs">
                            <button
                              onClick={() => {
                                setGroupItems(prev => prev.map(g => g.id === item.id ? { ...g, status: 'Belum Siap' } : g));
                              }}
                              className={`flex-1 text-center py-2 text-[10px] font-extrabold rounded-lg transition-all cursor-pointer ${
                                item.status === 'Belum Siap'
                                  ? 'bg-rose-600 text-white shadow-sm'
                                  : 'text-slate-500 hover:text-slate-850'
                              }`}
                            >
                              Belum
                            </button>
                            <button
                              onClick={() => {
                                setGroupItems(prev => prev.map(g => g.id === item.id ? { ...g, status: 'Sedang Disiapkan' } : g));
                              }}
                              className={`flex-1 text-center py-2 text-[10px] font-extrabold rounded-lg transition-all cursor-pointer ${
                                item.status === 'Sedang Disiapkan'
                                  ? 'bg-amber-500 text-white shadow-sm'
                                  : 'text-slate-500 hover:text-slate-850'
                              }`}
                            >
                              Progres
                            </button>
                            <button
                              onClick={() => {
                                setGroupItems(prev => prev.map(g => g.id === item.id ? { ...g, status: 'Sudah Siap' } : g));
                              }}
                              className={`flex-1 text-center py-2 text-[10px] font-extrabold rounded-lg transition-all cursor-pointer ${
                                item.status === 'Sudah Siap'
                                  ? 'bg-indigo-600 text-white shadow-sm'
                                  : 'text-slate-500 hover:text-slate-850'
                              }`}
                            >
                              Siap
                            </button>
                          </div>
                        </div>

                        {/* Interactive PIC and Notes Fields */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                          <div className="space-y-1">
                            <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Penanggung Jawab (PIC)</label>
                            <select
                              value={item.pic}
                              onChange={(e) => {
                                const picVal = e.target.value;
                                setGroupItems(prev => prev.map(g => g.id === item.id ? { ...g, pic: picVal } : g));
                              }}
                              className="w-full bg-slate-50/80 border border-slate-200 rounded-xl text-xs p-2.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer text-slate-700"
                            >
                              <option value="">-- Tanpa PIC --</option>
                              {MEMBERS.map(m => (
                                <option key={m} value={m}>{m}</option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Catatan / Detail</label>
                            <input
                              type="text"
                              value={item.notes || ''}
                              placeholder="Ketik catatan tambahan..."
                              onChange={(e) => {
                                const notesVal = e.target.value;
                                setGroupItems(prev => prev.map(g => g.id === item.id ? { ...g, notes: notesVal } : g));
                              }}
                              className="w-full bg-slate-50/80 border border-slate-200 rounded-xl text-xs p-2.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-700 placeholder-slate-400"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                </div>

              </div>

            </motion.div>
          )}

          {/* PERALATAN INDIVIDU TAB */}
          {activeTab === 'individu' && (
            <motion.div
              key="individu-view"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              
              {/* Member Selector: Desktop (Horizontal Strip) vs Mobile (Elegant Menu) */}
              <div className="space-y-2">
                {/* 1. Desktop Selector (hidden on mobile) */}
                <div className="hidden md:flex bg-white border border-slate-200 p-3.5 rounded-2xl shadow-sm items-center gap-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400 pl-2 pr-1 shrink-0 font-display">
                    Pilih Anggota:
                  </span>
                  <div className="flex gap-2.5 overflow-x-auto py-1">
                    {MEMBERS.map(member => {
                      const isSelected = selectedMember === member;
                      const progress = getMemberProgress(member);
                      return (
                        <button
                          key={member}
                          onClick={() => setSelectedMember(member)}
                          className={`flex items-center gap-2.5 px-4.5 py-2.5 rounded-xl transition-all cursor-pointer border shrink-0 font-medium ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 font-bold shadow-md scale-[1.02]'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                          }`}
                        >
                          <span className={`h-2.5 w-2.5 rounded-full ${isSelected ? 'bg-amber-400 animate-pulse' : 'bg-slate-300'}`}></span>
                          <span className="text-xs sm:text-sm">{member}</span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            isSelected ? 'bg-indigo-800 text-indigo-100' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {progress.percent}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Mobile Dropdown Menu Selector (shown on mobile, hidden on desktop) */}
                <div className="flex md:hidden flex-col relative">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 pl-1 font-display">
                    Pilih Anggota Regu:
                  </label>
                  
                  {/* Dropdown Button */}
                  <button
                    onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                    className="w-full bg-white border border-slate-200 rounded-2xl p-3.5 flex items-center justify-between shadow-sm hover:bg-slate-50 active:bg-slate-100 transition-all text-left focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center font-extrabold text-sm text-indigo-600">
                        {selectedMember.substring(0, 2)}
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Anggota Terpilih</span>
                        <span className="text-sm font-bold text-slate-800">{selectedMember}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-full">
                        {getMemberProgress(selectedMember).percent}% Ready
                      </span>
                      <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform duration-250 ${
                        mobileMenuOpen ? 'rotate-180 text-indigo-600' : ''
                      }`} />
                    </div>
                  </button>

                  {/* Dropdown Menu Overlay */}
                  <AnimatePresence>
                    {mobileMenuOpen && (
                      <>
                        {/* Invisible backdrop to close menu on outside tap */}
                        <div 
                          className="fixed inset-0 z-40 bg-black/5" 
                          onClick={() => setMobileMenuOpen(false)}
                        ></div>

                        <motion.div
                          initial={{ opacity: 0, y: -8, scale: 0.95 }}
                          animate={{ opacity: 1, y: 4, scale: 1 }}
                          exit={{ opacity: 0, y: -8, scale: 0.95 }}
                          transition={{ duration: 0.15 }}
                          className="absolute top-full left-0 right-0 z-50 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden mt-1 divide-y divide-slate-100"
                        >
                          <div className="py-1.5 max-h-72 overflow-y-auto">
                            {MEMBERS.map(member => {
                              const isSelected = selectedMember === member;
                              const progress = getMemberProgress(member);
                              return (
                                <button
                                  key={member}
                                  onClick={() => {
                                    setSelectedMember(member);
                                    setMobileMenuOpen(false);
                                  }}
                                  className={`w-full px-4 py-3 flex items-center justify-between text-left transition-colors cursor-pointer ${
                                    isSelected 
                                      ? 'bg-indigo-50/70 hover:bg-indigo-50 font-semibold' 
                                      : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <div className="flex items-center gap-3">
                                    <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-xs ${
                                      isSelected 
                                        ? 'bg-indigo-600 text-white shadow-sm' 
                                        : 'bg-slate-100 text-slate-600'
                                    }`}>
                                      {member.substring(0, 2)}
                                    </div>
                                    <div>
                                      <p className={`text-xs ${isSelected ? 'text-indigo-950 font-bold' : 'text-slate-700'}`}>{member}</p>
                                      <p className="text-[10px] text-slate-400 font-medium">
                                        {progress.checkedCount} dari {progress.totalCount} item dikemas
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                      isSelected 
                                        ? 'bg-indigo-100 text-indigo-800' 
                                        : 'bg-slate-100 text-slate-600'
                                    }`}>
                                      {progress.percent}%
                                    </span>
                                    {isSelected && <Check className="h-4 w-4 text-indigo-600" />}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Active Selected Member Info Bar */}
              <div className="bg-gradient-to-r from-slate-900 via-slate-950 to-indigo-950 text-white p-5 rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-slate-800">
                <div className="flex items-center gap-4">
                  <div className="h-12 w-12 rounded-full bg-indigo-600 text-white flex items-center justify-center font-extrabold text-lg shadow-md">
                    {selectedMember.substring(0, 2)}
                  </div>
                  <div>
                    <h3 className="text-lg font-bold font-display flex items-center gap-2">
                      Persiapan {selectedMember}
                      <span className="text-xs font-semibold bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full border border-slate-700">
                        Pribadi
                      </span>
                    </h3>
                    <p className="text-xs text-slate-300 font-medium">Silakan checklist barang-barang yang sudah dimasukkan ke dalam ransel (carrier)</p>
                  </div>
                </div>

                {/* Progress Bar Info */}
                <div className="w-full md:w-72 space-y-1.5 text-xs">
                  <div className="flex justify-between font-bold">
                    <span>Progres Pengemasan</span>
                    <span>{getMemberProgress(selectedMember).checkedCount} / {getMemberProgress(selectedMember).totalCount} Item ({getMemberProgress(selectedMember).percent}%)</span>
                  </div>
                  <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden border border-slate-750">
                    <div 
                      className="h-full bg-indigo-500 rounded-full transition-all"
                      style={{ width: `${getMemberProgress(selectedMember).percent}%` }}
                    ></div>
                  </div>
                </div>
              </div>

              {/* Search & SubCategory Tabs filter */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row gap-3 justify-between items-stretch">
                {/* Search query input */}
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input 
                    type="text"
                    placeholder={`Cari perlengkapan pribadi ${selectedMember}...`}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50/50"
                  />
                </div>

                {/* Category selectors */}
                <div className="flex bg-slate-100 p-1 rounded-xl self-start sm:self-auto shrink-0">
                  <button
                    onClick={() => setCategoryFilter('Semua')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      categoryFilter === 'Semua' 
                        ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/40' 
                        : 'text-slate-500 hover:text-indigo-700'
                    }`}
                  >
                    Semua ({INDIVIDUAL_ITEMS.length})
                  </button>
                  <button
                    onClick={() => setCategoryFilter('Pokok')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      categoryFilter === 'Pokok' 
                        ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/40' 
                        : 'text-slate-500 hover:text-indigo-700'
                    }`}
                  >
                    Peralatan Pokok ({INDIVIDUAL_ITEMS.filter(i => i.category === 'Pokok').length})
                  </button>
                  <button
                    onClick={() => setCategoryFilter('Sekunder')}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                      categoryFilter === 'Sekunder' 
                        ? 'bg-white text-indigo-700 shadow-sm border border-slate-200/40' 
                        : 'text-slate-500 hover:text-indigo-700'
                    }`}
                  >
                    Peralatan Sekunder ({INDIVIDUAL_ITEMS.filter(i => i.category === 'Sekunder').length})
                  </button>
                </div>
              </div>

              {/* Grid of Equipment SubCategories */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* 1. PERALATAN POKOK SECTIONS */}
                {(categoryFilter === 'Semua' || categoryFilter === 'Pokok') && (
                  <div className="space-y-6">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 pl-1 font-display">
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-500"></span>
                      Peralatan Pokok (Wajib Utama)
                    </h4>

                    {/* Subcategories */}
                    {['Perlengkapan Dasar', 'Pakaian', 'Makan dan minum', 'Bacaan, dokumen dan alat tulis', 'Perlengkapan mandi'].map(subCat => {
                      const itemsInSub = filteredIndividualItems.filter(i => i.category === 'Pokok' && i.subCategory === subCat);
                      if (itemsInSub.length === 0) return null;
                      const subProgress = getSubcategoryProgress(selectedMember, subCat);

                      return (
                        <div key={subCat} className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                          
                          {/* Subcategory header status */}
                          <div className="bg-slate-50 px-4 py-3 border-b border-slate-100 flex justify-between items-center">
                            <span className="font-bold text-slate-800 text-xs sm:text-sm">{subCat}</span>
                            <span className="text-[10px] font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full font-bold">
                              {subProgress.checked} / {subProgress.total} Siap
                            </span>
                          </div>

                          {/* Items checklist */}
                          <div className="divide-y divide-slate-100 p-2 space-y-0.5">
                            {itemsInSub.map(item => {
                              const checked = isItemChecked(selectedMember, item.id);
                              return (
                                <div 
                                  key={item.id}
                                  onClick={() => toggleIndividualItem(selectedMember, item.id)}
                                  className="flex items-center justify-between p-3 hover:bg-slate-50/60 rounded-xl transition-all duration-150 cursor-pointer text-xs sm:text-sm select-none"
                                >
                                  <div className="flex items-center gap-3 pr-2">
                                    <div className="text-indigo-600">
                                      {checked ? (
                                        <CheckSquare className="h-5 w-5 text-indigo-600 shrink-0" />
                                      ) : (
                                        <Square className="h-5 w-5 text-slate-300 shrink-0" />
                                      )}
                                    </div>
                                    <span className={`font-medium ${checked ? 'line-through text-slate-400 font-normal' : 'text-slate-700'}`}>
                                      {item.name}
                                    </span>
                                  </div>
                                  
                                  {item.qty && (
                                    <span className="bg-slate-100 text-slate-500 font-mono text-[10px] px-2 py-0.5 rounded-md font-semibold shrink-0">
                                      {item.qty}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 2. PERALATAN SEKUNDER SECTION */}
                {(categoryFilter === 'Semua' || categoryFilter === 'Sekunder') && (
                  <div className="space-y-6">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 pl-1 font-display">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
                      Peralatan Sekunder (Pendukung)
                    </h4>

                    {/* Single Secondary block */}
                    {(() => {
                      const secondaryItems = filteredIndividualItems.filter(i => i.category === 'Sekunder');
                      if (secondaryItems.length === 0) return null;
                      const subProgress = getSubcategoryProgress(selectedMember, 'Sekunder');

                      return (
                        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                          
                          <div className="bg-slate-50 px-4 py-3 border-b border-slate-100 flex justify-between items-center">
                            <span className="font-bold text-slate-800 text-xs sm:text-sm">Perlengkapan Sekunder</span>
                            <span className="text-[10px] font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full font-bold">
                              {subProgress.checked} / {subProgress.total} Siap
                            </span>
                          </div>

                          <div className="divide-y divide-slate-100 p-2 space-y-0.5">
                            {secondaryItems.map(item => {
                              const checked = isItemChecked(selectedMember, item.id);
                              return (
                                <div 
                                  key={item.id}
                                  onClick={() => toggleIndividualItem(selectedMember, item.id)}
                                  className="flex items-center justify-between p-3 hover:bg-slate-50/60 rounded-xl transition-all duration-150 cursor-pointer text-xs sm:text-sm select-none"
                                >
                                  <div className="flex items-center gap-3 pr-2">
                                    <div className="text-indigo-600">
                                      {checked ? (
                                        <CheckSquare className="h-5 w-5 text-indigo-600 shrink-0" />
                                      ) : (
                                        <Square className="h-5 w-5 text-slate-300 shrink-0" />
                                      )}
                                    </div>
                                    <span className={`font-medium ${checked ? 'line-through text-slate-400 font-normal' : 'text-slate-700'}`}>
                                      {item.name}
                                    </span>
                                  </div>
                                  
                                  {item.qty && (
                                    <span className="bg-slate-100 text-slate-500 font-mono text-[10px] px-2 py-0.5 rounded-md font-semibold shrink-0">
                                      {item.qty}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                        </div>
                      );
                    })()}
                  </div>
                )}

              </div>

            </motion.div>
          )}

        </AnimatePresence>

      </main>

      {/* 4. MODAL: Tech Guide Info */}
      <AnimatePresence>
        {showTechGuide && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-slate-100"
            >
              
              {/* Modal Header */}
              <div className="bg-slate-950 text-white p-5 flex justify-between items-center border-b border-slate-900">
                <div className="flex items-center gap-2">
                  <Compass className="h-5 w-5 text-amber-400 animate-spin" />
                  <h3 className="font-bold text-sm sm:text-base font-display">Petunjuk Teknis Peralatan Peserta Kembara</h3>
                </div>
                <button 
                  onClick={() => setShowTechGuide(false)}
                  className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-6 text-xs sm:text-sm text-slate-600 leading-relaxed">
                
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-800 text-sm border-b border-slate-100 pb-1">I. Peralatan Pokok</h4>
                  <p>Adalah perlengkapan dasar navigasi, keselamatan, pakaian, serta makanan yang <strong>wajib dibawa</strong> secara mandiri oleh setiap peserta:</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Ransel carrier berukuran 40L atau 60L yang ideal memuat semua isi di dalam.</li>
                    <li>Senter cadangan dan pisau utilitas kecil.</li>
                    <li>Perlengkapan identitas pribadi (mushaf Quran, buku catatan, pulpen, obat khusus).</li>
                    <li>Mantel hujan (ponco) yang multifungsi untuk berteduh darurat.</li>
                  </ul>
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-slate-800 text-sm border-b border-slate-100 pb-1">II. Peralatan Sekunder</h4>
                  <p>Perlengkapan penunjang untuk kehangatan, komunikasi kelompok, dan higienitas pribadi selama berkemah:</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>Baterai cadangan untuk senter & bola lampu darurat.</li>
                    <li>Sarung tangan dan kupluk hangat untuk cuaca pegunungan malam hari.</li>
                    <li>Kaos cadangan Pandu Keadilan untuk event resmi.</li>
                  </ul>
                </div>

                <div className="space-y-2">
                  <h4 className="font-bold text-slate-800 text-sm border-b border-slate-100 pb-1">III. Tanggung Jawab Regu</h4>
                  <p>Semua anggota regu wajib berkolaborasi dalam menyelesaikan checklist Regu Bersama. Penunjukan PIC akan sangat membantu percepatan koordinasi!</p>
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 flex items-start gap-2">
                    <Info className="h-4.5 w-4.5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-xs">Sewa Tenda Regu</p>
                      <p className="text-[11px] mt-0.5">Jika membutuhkan info penyewaan tenda, silakan hubungi kontak panitia resmi Kusbiantoro (+62 857-7696-0436) segera.</p>
                    </div>
                  </div>
                </div>

              </div>

              {/* Modal Footer */}
              <div className="p-4 border-t border-slate-100 flex justify-end">
                <button
                  onClick={() => setShowTechGuide(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-4 py-2 rounded-xl text-xs cursor-pointer transition-all"
                >
                  Tutup Petunjuk
                </button>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 5. MODAL: Google Sheets Sync conflict choice (Upload vs Download) */}
      <AnimatePresence>
        {showSyncModal && syncChoicePending && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-5"
            >
              
              <div className="flex items-center gap-3 text-amber-600">
                <div className="p-2.5 bg-amber-100 rounded-2xl">
                  <FileSpreadsheet className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 text-sm sm:text-base font-display">Data Konflik Google Sheets</h3>
                  <p className="text-xs text-slate-400">Pilih arah sinkronisasi data</p>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Kami mendeteksi terdapat data checklist yang tersimpan di Google Sheets Anda. Apakah Anda ingin mengunduh data dari Cloud (menimpa data browser Anda saat ini), atau mengunggah data browser lokal Anda untuk memperbarui Google Sheets?
              </p>

              <div className="space-y-2 pt-2">
                <button
                  onClick={() => resolveSyncChoice('cloud')}
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-4 rounded-xl text-xs sm:text-sm transition-all shadow-sm cursor-pointer flex items-center justify-between"
                >
                  <span>Gunakan Data Google Sheets (Cloud)</span>
                  <Check className="h-4 w-4 text-indigo-200" />
                </button>
                
                <button
                  onClick={() => resolveSyncChoice('local')}
                  className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-semibold py-3 px-4 rounded-xl text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-between"
                >
                  <span>Unggah Data Browser Lokal</span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 3. Footer: Konfigurasi Jembatan Apps Script */}
      <footer className="bg-slate-900 text-slate-100 border-t border-slate-800 mt-16 shadow-2xl relative overflow-hidden shrink-0">
        <div className="absolute right-0 top-0 w-80 h-80 bg-indigo-500/5 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute left-0 bottom-0 w-80 h-80 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none"></div>

        <div className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8 relative z-10 space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-slate-800 pb-6">
            <div className="flex items-start gap-3">
              <div className="p-3 bg-indigo-950 text-indigo-400 rounded-2xl border border-indigo-800/40 shrink-0">
                <FileSpreadsheet className="h-6 w-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-bold text-white text-base sm:text-lg font-display">Konfigurasi Jembatan Apps Script (Real-time Google Sheets)</h4>
                  <span className="inline-flex items-center gap-1 bg-emerald-950 text-emerald-300 text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-emerald-800/40">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    Polling Real-time Aktif
                  </span>
                </div>
                <p className="text-xs text-slate-400 font-medium mt-1">Gunakan konfigurasi jembatan ini agar perubahan di Google Sheets langsung ter-update di dashboard secara instan dan sebaliknya</p>
              </div>
            </div>

            {/* Premium switch button to collapse/expand config */}
            <div className="flex items-center gap-3 bg-slate-950/60 p-3 px-4 rounded-2xl border border-slate-800/60 self-start md:self-auto shadow-md">
              <span className="text-xs font-bold text-slate-300 font-display">Tampilkan Konfigurasi:</span>
              <button
                type="button"
                onClick={() => {
                  const next = !showAppsScriptConfig;
                  setShowAppsScriptConfig(next);
                  localStorage.setItem('kembara_show_apps_script_config', String(next));
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 focus:ring-offset-slate-900 ${
                  showAppsScriptConfig ? 'bg-indigo-600' : 'bg-slate-750'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    showAppsScriptConfig ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          <AnimatePresence initial={false}>
            {showAppsScriptConfig && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3, ease: 'easeInOut' }}
                className="overflow-hidden"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-2">
                  {/* Left side: Authentication & Setup State (5 cols) */}
                  <div className="lg:col-span-5 space-y-6">
                    <div className="bg-slate-950/50 border border-slate-800/60 rounded-2xl p-5 space-y-4">
                      <h5 className="text-xs font-bold uppercase tracking-widest text-slate-400 font-display flex items-center gap-1.5">
                        <Compass className="h-4 w-4 text-indigo-400 animate-pulse" />
                        Status Jembatan Web App
                      </h5>

                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400">URL Jembatan Apps Script</label>
                          <input
                            type="text"
                            value={webAppUrl}
                            onChange={(e) => {
                              const val = e.target.value;
                              setWebAppUrl(val);
                              localStorage.setItem('kembara_web_app_url', val);
                            }}
                            placeholder="Masukkan URL Jembatan Apps Script kustom Anda"
                            className="w-full bg-slate-900 text-indigo-300 border border-slate-800 rounded-xl px-3 py-2 text-[11px] font-mono focus:outline-none focus:border-indigo-500 transition-all shadow-inner"
                          />
                          <div className="flex gap-2 mt-1">
                            <button
                              type="button"
                              onClick={() => {
                                const defaultUrl = 'https://script.google.com/macros/s/AKfycby9pHrnHeXk_E9cEDLHGddI0l2d3baNE5HmYUmaqRzXcZ8NKYQVtmL2iCCoIYZu9LgD/exec';
                                setWebAppUrl(defaultUrl);
                                localStorage.setItem('kembara_web_app_url', defaultUrl);
                              }}
                              className="text-[9px] bg-indigo-950/40 hover:bg-indigo-900/40 text-indigo-300 font-bold px-2 py-1 rounded border border-indigo-800/40 transition-colors cursor-pointer"
                            >
                              Gunakan URL Default (Demo Bersama)
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setWebAppUrl('');
                                localStorage.setItem('kembara_web_app_url', '');
                              }}
                              className="text-[9px] bg-slate-900/60 hover:bg-slate-800 text-slate-400 font-bold px-2 py-1 rounded border border-slate-800 transition-colors cursor-pointer"
                            >
                              Kosongkan / Offline
                            </button>
                          </div>
                        </div>

                        {/* Penjelasan Edukatif & Solutif tentang Mengapa tidak tersimpan di Sheet Kustom */}
                        <div className="bg-amber-950/20 border border-amber-900/30 rounded-xl p-3 text-[11px] text-amber-200/90 leading-relaxed font-medium space-y-1.5">
                          <p className="font-bold text-amber-400 flex items-center gap-1.5">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            Mengapa tidak tersimpan di Google Sheet Anda?
                          </p>
                          <p>
                            URL Jembatan bawaan (Default) terikat secara permanen pada spreadsheet demo bersama milik developer. Jika Anda mengisi data di dashboard ini menggunakan URL default tersebut, data hanya akan terkirim ke spreadsheet demo, bukan spreadsheet kustom Anda.
                          </p>
                          <p className="text-indigo-300 font-semibold">
                            💡 SOLUSI: Agar data tersimpan langsung di Google Sheet kustom Anda (seperti link yang Anda berikan), Anda wajib menyalin kode Apps Script di samping kanan, memasangnya di Spreadsheet Anda sendiri, memilih "Deploy as Web App" (Who has access: Anyone), lalu menempelkan URL barunya di atas!
                          </p>
                        </div>

                        {/* Salin Link Sinkronisasi Multi-Device */}
                        {webAppUrl && (
                          <div className="bg-indigo-950/40 border border-indigo-900/35 rounded-xl p-3 text-[11px] text-indigo-200/90 leading-relaxed font-medium space-y-2">
                            <p className="font-bold text-indigo-400 flex items-center gap-1.5">
                              <Share2 className="h-3.5 w-3.5 shrink-0" />
                              Buka di HP / Device Teman Regu Anda
                            </p>
                            <p>
                              Agar HP atau perangkat teman regu lainnya bisa <span className="text-indigo-300 font-bold">langsung tersambung ke Google Sheet yang sama</span> tanpa harus melakukan copy-paste kode Apps Script lagi, cukup bagikan link kustom di bawah ini!
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                const baseUrl = window.location.origin + window.location.pathname;
                                const shareUrl = `${baseUrl}?bridge=${encodeURIComponent(webAppUrl)}${spreadsheetId ? `&sheetId=${encodeURIComponent(spreadsheetId)}` : ''}`;
                                navigator.clipboard.writeText(shareUrl);
                                alert('Link Sinkronisasi Regu berhasil disalin! Kirimkan link ini ke WhatsApp grup regu Anda. Ketika diklik, HP mereka akan langsung otomatis tersambung ke Google Sheet Anda.');
                              }}
                              className="w-full flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-1.5 px-3 rounded-lg border border-indigo-500 transition-colors cursor-pointer text-xs shadow-md shadow-indigo-950/40"
                            >
                              <Copy className="h-3 w-3" />
                              Salin Link Sinkronisasi Regu 🧭
                            </button>
                          </div>
                        )}

                        <div className="space-y-2 text-xs font-medium text-slate-300 pt-1">
                          <div className="flex justify-between py-1 border-b border-slate-900/60">
                            <span className="text-slate-400">Hubungan Otomatis:</span>
                            <span className="text-emerald-400 font-bold">● Terhubung Otomatis</span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-900/60">
                            <span className="text-slate-400">Status Jembatan:</span>
                            <span className="flex items-center gap-1 font-bold">
                              {syncStatus === 'synced' && <span className="text-emerald-400">● Tersinkronisasi</span>}
                              {syncStatus === 'saving' && <span className="text-amber-400 animate-pulse">● Menyinkronkan...</span>}
                              {syncStatus === 'error' && <span className="text-rose-400">● Bermasalah/Putus</span>}
                              {syncStatus === 'idle' && <span className="text-slate-400">● Offline/Diam</span>}
                            </span>
                          </div>
                          <div className="flex justify-between py-1">
                            <span className="text-slate-400">Pembaruan Terakhir:</span>
                            <span className="text-slate-200 font-bold">{lastSynced ? `${lastSynced}` : '-'}</span>
                          </div>
                        </div>

                        <button
                          onClick={async () => {
                            setSyncStatus('saving');
                            try {
                              const success = await saveToWebApp(webAppUrl, checklists, groupItems);
                              if (success) {
                                const nowStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                                setLastSynced(nowStr);
                                localStorage.setItem('kembara_last_synced', nowStr);
                                setSyncStatus('synced');
                              } else {
                                setSyncStatus('error');
                              }
                            } catch (err) {
                              console.error(err);
                              setSyncStatus('error');
                            }
                          }}
                          disabled={syncStatus === 'saving'}
                          className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold py-2.5 px-4 rounded-xl shadow-sm transition-all cursor-pointer"
                        >
                          <RefreshCw className={`h-4 w-4 ${syncStatus === 'saving' ? 'animate-spin' : ''}`} />
                          Sinkronkan Sekarang
                        </button>
                      </div>
                    </div>

                    <div className="bg-slate-950/30 border border-slate-800/40 rounded-2xl p-5 space-y-3">
                      <h5 className="text-xs font-bold uppercase tracking-widest text-slate-400 font-display flex items-center gap-1.5">
                        <TrendingUp className="h-4 w-4 text-indigo-400" />
                        Bagaimana Jembatan Ini Bekerja?
                      </h5>
                      <ul className="text-xs text-slate-400 space-y-2.5 leading-relaxed font-medium">
                        <li className="flex gap-2">
                          <span className="text-indigo-400 font-bold shrink-0">1.</span>
                          <span>Setiap perubahan checklist di dashboard ini langsung terunggah otomatis ke Google Sheets Anda dalam waktu 2 detik (Auto-sync debounced).</span>
                        </li>
                        <li className="flex gap-2">
                          <span className="text-emerald-400 font-bold shrink-0">2.</span>
                          <span>Setiap perubahan manual di Google Sheets Anda akan terdeteksi otomatis oleh background-polling dashboard kami setiap 10 detik dan langsung ter-update di dashboard tanpa refresh!</span>
                        </li>
                      </ul>
                    </div>
                  </div>

                  {/* Right side: Apps Script Setup Instructions & Code Block (7 cols) */}
                  <div className="lg:col-span-7 space-y-4 flex flex-col justify-between">
                    <div>
                      <h5 className="text-xs font-bold uppercase tracking-widest text-slate-400 font-display flex items-center gap-1.5">
                        <Sparkles className="h-4 w-4 text-indigo-400 animate-pulse" />
                        Kode Google Apps Script Untuk Google Sheets Anda
                      </h5>
                      <p className="text-xs text-slate-400 leading-relaxed mt-1.5 font-medium">
                        Gunakan skrip kustom di Google Sheets Anda untuk mewarnai tabel secara otomatis (formatting) sesuai status secara real-time dan mengaktifkan fitur pencarian kelengkapan regu:
                      </p>

                      {/* Steps */}
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px] text-slate-400 font-medium">
                        <div className="bg-slate-950/20 p-2.5 rounded-lg border border-slate-800/40">
                          <p className="font-bold text-slate-200">Langkah 1:</p>
                          <p className="mt-0.5">Buka Google Sheets kelompok Anda, lalu klik menu <span className="font-bold text-slate-200">Extensions</span> &gt; <span className="font-bold text-slate-200">Apps Script</span>.</p>
                        </div>
                        <div className="bg-slate-950/20 p-2.5 rounded-lg border border-slate-800/40">
                          <p className="font-bold text-slate-200">Langkah 2:</p>
                          <p className="mt-0.5">Hapus seluruh isi editor default, lalu klik tombol <span className="font-bold text-indigo-400">"Salin Kode Apps Script"</span> di bawah ini.</p>
                        </div>
                        <div className="bg-slate-950/20 p-2.5 rounded-lg border border-slate-800/40">
                          <p className="font-bold text-slate-200">Langkah 3:</p>
                          <p className="mt-0.5">Tempelkan kode (Ctrl+V) ke editor Apps Script, simpan (ikon disk), lalu refresh Google Sheets Anda.</p>
                        </div>
                        <div className="bg-slate-950/20 p-2.5 rounded-lg border border-slate-800/40">
                          <p className="font-bold text-slate-200">Langkah 4:</p>
                          <p className="mt-0.5">Gunakan menu kustom baru <span className="font-bold text-indigo-400">"KEMBARA Menu 🧭"</span> yang otomatis muncul di Google Sheets Anda!</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3 pt-2">
                      <div className="relative">
                        <textarea
                          readOnly
                          value={GOOGLE_APPS_SCRIPT_CODE}
                          className="w-full h-36 bg-slate-950 text-indigo-300 p-3.5 rounded-2xl text-[10px] font-mono leading-relaxed border border-slate-800 focus:outline-none resize-none shadow-inner"
                        />
                        <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950 to-transparent pointer-events-none rounded-b-2xl"></div>
                      </div>

                      <button
                        onClick={handleCopyScript}
                        className={`w-full py-3 px-4 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer ${
                          copiedScript
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white'
                        }`}
                      >
                        {copiedScript ? (
                          <>
                            <Check className="h-4 w-4" />
                            Kode Apps Script Berhasil Disalin!
                          </>
                        ) : (
                          <>
                            <RefreshCw className="h-4 w-4" />
                            Salin Kode Apps Script
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="pt-6 border-t border-slate-800 text-center text-[10px] text-slate-500 font-mono">
            KEMBARA MONITORING SYSTEM • KEMAH BELA NEGARA READYNESS SYSTEM • ALL RIGHTS RESERVED © 2026
          </div>
        </div>
      </footer>

      {/* Floating Sync/Status Badge on bottom right corner */}
      {webAppUrl && (
        <div className="fixed bottom-4 right-4 bg-slate-900/90 text-white text-[10px] sm:text-xs font-semibold py-2 px-3 rounded-full shadow-lg border border-slate-800 flex items-center gap-2 backdrop-blur-md z-40 transition-all">
          <span className={`h-1.5 w-1.5 rounded-full ${
            syncStatus === 'synced' ? 'bg-emerald-400' :
            syncStatus === 'saving' ? 'bg-amber-400 animate-ping' : 'bg-rose-400'
          }`}></span>
          <span>
            {syncStatus === 'saving' && 'Menyinkronkan...'}
            {syncStatus === 'synced' && `Synced (${lastSynced || 'sekarang'})`}
            {syncStatus === 'idle' && 'Terhubung'}
            {syncStatus === 'error' && 'Sync Gagal'}
          </span>
        </div>
      )}

    </div>
  );
}
