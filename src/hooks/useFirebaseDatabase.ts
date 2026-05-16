import { useEffect, useState, useMemo } from 'react';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { onAuthStateChanged, User, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot, collection, query, writeBatch, deleteDoc } from 'firebase/firestore';
import { toast } from 'sonner';

export interface FirebaseDataStore {
  user: User | null;
  loading: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  
  metrics: any;
  setMetrics: (m: any) => void;
  
  errorLedger: any[];
  setErrorLedger: (ledger: any[]) => void;
  
  savedCases: any[];
  saveCaseToDb: (c: any) => void;
  deleteSavedCase: (id: string) => void;
  
  addCaseCache: (cacheItem: any) => void;
  addEvaluation: (evalItem: any) => void;

  flashcards: any[];
  updateFlashcards: (fc: any[]) => void;
  
  syncLocalDataToCloud: (u: User) => Promise<void>;
  syncCloudDataToLocal: () => void;
}

export function useFirebaseDatabase(): FirebaseDataStore {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  
  // Local states
  const [metrics, setMetrics] = useState<any>({ casesGenerated: 0, generatedBySubspecialty: {} });
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [casesCache, setCasesCache] = useState<any[]>([]);
  const [savedCases, setSavedCases] = useState<any[]>([]);
  const [errorLedger, setErrorLedger] = useState<any[]>([]);
  const [flashcards, setFlashcards] = useState<any[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setLoading(false);
      if (u) {
        try {
          await setDoc(doc(db, `users/${u.uid}`), {
            email: u.email || null,
            displayName: u.displayName || null,
            photoURL: u.photoURL || null,
            lastLogin: new Date().toISOString(),
          }, { merge: true });
        } catch (e) {
          console.error("Failed to save login info", e);
        }
      }
    });
    return unsub;
  }, []);

  const syncLocalDataToCloud = async (u: User) => {
    try {
      const pref = localStorage.getItem('echo_sync_pref');
      if (pref === 'local') return; // Do not upload if local only
      
      const promises: Promise<void>[] = [];
      
      // 1. Metrics
      const mStr = localStorage.getItem('cardioMetrics');
      if (mStr) {
         try {
            const m = JSON.parse(mStr);
            const dbMetrics = {
              userId: u.uid,
              casesGenerated: m.casesGenerated || 0,
              generatedBySubspecialty: m.generatedBySubspecialty || {}
            };
            promises.push(setDoc(doc(db, `users/${u.uid}/metrics/dashboard`), dbMetrics, { merge: true }));
            
            for (const ev of m.evaluations || []) {
                const eId = ev.id || Math.random().toString(36).slice(2);
                promises.push(setDoc(doc(db, `users/${u.uid}/evaluations/${eId}`), { ...ev, userId: u.uid }, { merge: true }));
            }
            for (const c of m.casesCache || []) {
                const cId = c.id || Math.random().toString(36).slice(2);
                promises.push(setDoc(doc(db, `users/${u.uid}/casesCache/${cId}`), { ...c, userId: u.uid }, { merge: true }));
            }
            for (const sc of m.savedCases || []) {
                const scId = sc.id || Math.random().toString(36).slice(2);
                promises.push(setDoc(doc(db, `users/${u.uid}/savedCases/${scId}`), { ...sc, userId: u.uid }, { merge: true }));
            }
         } catch(e) { console.error('metrics parse error', e); }
      }

      // 2. Error Ledger
      const lStr = localStorage.getItem('cardio_error_ledger');
      if (lStr) {
         try {
            const arr = JSON.parse(lStr);
            for (const it of arr) {
                const id = it.id || Math.random().toString(36).slice(2);
                promises.push(setDoc(doc(db, `users/${u.uid}/errorLedger/${id}`), { ...it, userId: u.uid }, { merge: true }));
            }
         } catch(e) {}
      }

      // 3. Flashcards
      const fStr = localStorage.getItem('cardio_flashcards');
      if (fStr) {
         try {
            const arr = JSON.parse(fStr);
            for (const fc of arr) {
                const id = fc.id || Math.random().toString(36).slice(2);
                promises.push(setDoc(doc(db, `users/${u.uid}/flashcards/${id}`), { ...fc, userId: u.uid }, { merge: true }));
            }
         } catch(e) {}
      }

      await Promise.all(promises);
      if (promises.length > 0) {
        toast.success(`Synced local data to cloud`);
      }
      console.log('Successfully synced local data to cloud');
    } catch(e) {
      console.error('syncLocalDataToCloud error:', e);
    }
  };

  const syncCloudDataToLocal = () => {
    if (!user) {
      toast.error('You must be signed in to sync cloud data.');
      return;
    }
    
    try {
      localStorage.setItem('cardioMetrics', JSON.stringify(metrics));
      localStorage.setItem('cardio_error_ledger', JSON.stringify(errorLedger));
      localStorage.setItem('cardio_flashcards', JSON.stringify(flashcards));
      toast.success('Successfully synced cloud data to local storage.');
    } catch (e) {
      console.error('syncCloudDataToLocal error:', e);
      toast.error('Failed to sync cloud data to local storage.');
    }
  };

  const login = async () => {
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      if (result.user) {
         await syncLocalDataToCloud(result.user);
      }
    } catch (error) {
      console.error(error);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    if (!user) return;
    try {
      // 1. Metrics
      const unsubMetrics = onSnapshot(doc(db, `users/${user.uid}/metrics/dashboard`), (docSnap) => {
        if (docSnap.exists()) {
          setMetrics(docSnap.data());
        }
      }, (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}/metrics/dashboard`));
      
      // 2. Evaluations
      const unsubEvals = onSnapshot(collection(db, `users/${user.uid}/evaluations`), (snap) => {
        setEvaluations(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }, (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/evaluations`));

      // 3. Saved Cases
      const unsubSaved = onSnapshot(collection(db, `users/${user.uid}/savedCases`), (snap) => {
        setSavedCases(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }, (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/savedCases`));

      // 4. Cases Cache
      const unsubCache = onSnapshot(collection(db, `users/${user.uid}/casesCache`), (snap) => {
        setCasesCache(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }, (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/casesCache`));

      // 5. Error Ledger
      const unsubLedger = onSnapshot(collection(db, `users/${user.uid}/errorLedger`), (snap) => {
        setErrorLedger(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }, (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/errorLedger`));

      // 6. Flashcards
      const unsubFlashcards = onSnapshot(collection(db, `users/${user.uid}/flashcards`), (snap) => {
        setFlashcards(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }, (err) => handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/flashcards`));

      return () => {
        unsubMetrics(); unsubEvals(); unsubSaved(); unsubCache(); unsubLedger(); unsubFlashcards();
      };
    } catch (e) {
      console.error(e);
    }
  }, [user]);

  const updateMetrics = async (newMetrics: any) => {
    setMetrics(newMetrics);
    if (!user) return;
    try {
      const dbMetrics = {
        userId: user.uid,
        casesGenerated: newMetrics.casesGenerated || 0,
        generatedBySubspecialty: newMetrics.generatedBySubspecialty || {}
      };
      await setDoc(doc(db, `users/${user.uid}/metrics/dashboard`), dbMetrics, { merge: true });
    } catch (e) { handleFirestoreError(e, OperationType.WRITE, `users/${user.uid}/metrics/dashboard`); }
  };
  
  const updateErrorLedger = async (newLedger: any[]) => {
    setErrorLedger(newLedger);
    if (!user) return;
    try {
      const batch = writeBatch(db);
      for (const item of newLedger) {
        batch.set(doc(db, `users/${user.uid}/errorLedger/${item.id}`), { ...item, userId: user.uid }, { merge: true });
      }
      await batch.commit();
    } catch (e) { handleFirestoreError(e, OperationType.WRITE, `users/${user.uid}/errorLedger`); }
  }

  const updateFlashcards = async (newFc: any[]) => {
    setFlashcards(newFc);
    if (!user) return;
    try {
      const batch = writeBatch(db);
      for (const item of newFc) {
        batch.set(doc(db, `users/${user.uid}/flashcards/${item.id}`), { ...item, userId: user.uid }, { merge: true });
      }
      await batch.commit();
    } catch (e) { handleFirestoreError(e, OperationType.WRITE, `users/${user.uid}/flashcards`); }
  }

  const saveCaseToDb = async (c: any) => {
    if (!user) return;
    try {
      const id = c.id || Math.random().toString(36).slice(2);
      await setDoc(doc(db, `users/${user.uid}/savedCases/${id}`), {
        ...c,
        userId: user.uid
      }, { merge: true });
    } catch (e) { handleFirestoreError(e, OperationType.WRITE, `users/${user.uid}/savedCases`); }
  };

  const deleteSavedCase = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/savedCases/${id}`));
    } catch (e) { handleFirestoreError(e, OperationType.DELETE, `users/${user.uid}/savedCases/${id}`); }
  };

  const addCaseCache = async (cacheItem: any) => {
    if (!user) return;
    const id = Date.now().toString();
    try {
      await setDoc(doc(db, `users/${user.uid}/casesCache/${id}`), { ...cacheItem, userId: user.uid }, { merge: true });
    } catch (e) { handleFirestoreError(e, OperationType.WRITE, `users/${user.uid}/casesCache`); }
  };

  const addEvaluation = async (evaluation: any) => {
    if (!user) return;
    const id = Date.now().toString();
    try {
      await setDoc(doc(db, `users/${user.uid}/evaluations/${id}`), { ...evaluation, userId: user.uid }, { merge: true });
    } catch (e) { handleFirestoreError(e, OperationType.WRITE, `users/${user.uid}/evaluations`); }
  };

  const combinedMetrics = useMemo(() => ({
    ...metrics, evaluations, casesCache, savedCases
  }), [metrics, evaluations, casesCache, savedCases]);

  return {
    user, loading, login, logout,
    metrics: combinedMetrics,
    setMetrics: updateMetrics,
    errorLedger, setErrorLedger: updateErrorLedger,
    flashcards, updateFlashcards,
    savedCases, saveCaseToDb, deleteSavedCase,
    addCaseCache, addEvaluation,
    syncLocalDataToCloud, syncCloudDataToLocal
  };
}
