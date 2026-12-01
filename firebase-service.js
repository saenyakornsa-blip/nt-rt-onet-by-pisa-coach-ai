(function (global) {
  'use strict';

  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDiCVtmtGmUL4c5mJTRepLdR1tbPLaAlWI',
    authDomain: 'pisa-coach-korat.firebaseapp.com',
    projectId: 'pisa-coach-korat',
    storageBucket: 'pisa-coach-korat.firebasestorage.app',
    messagingSenderId: '422157120349',
    appId: '1:422157120349:web:d58ad176d77d7f42ff2eb4'
  };

  let app = null;
  let auth = null;
  let db = null;
  let currentUser = null;
  let unsubStats = null;
  let onAuthChangeCb = null;
  let onStatsChangeCb = null;
  let initStatus = 'pending'; // 'pending' | 'ready' | 'offline' | 'error'
  let initMessage = '';

  function isFileProtocol() {
    return global.location && global.location.protocol === 'file:';
  }

  function isGoogleUser(user) {
    if (!user || user.isAnonymous) return false;
    return Array.isArray(user.providerData) && user.providerData.some((p) => p.providerId === 'google.com');
  }

  function getAuthProviderName(user) {
    return isGoogleUser(user) ? 'google' : 'anonymous';
  }

  function normalizeAction(rawAction) {
    if (rawAction === 'copy') return 'copy';
    if (rawAction === 'live_run' || rawAction === 'run_live_ai') return 'run_live_ai';
    return 'open_ai';
  }

  function notifyAuth() {
    if (typeof onAuthChangeCb === 'function') {
      onAuthChangeCb({
        status: initStatus,
        message: initMessage,
        user: currentUser,
        isGoogle: isGoogleUser(currentUser)
      });
    }
  }

  async function upsertUserProfile(user) {
    if (!db || !user || !isGoogleUser(user)) return;
    const userRef = db.collection('users').doc(user.uid);
    const serverTs = global.firebase.firestore.FieldValue.serverTimestamp();

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(userRef);
      const email = String(user.email || '').slice(0, 160);
      const displayName = String(user.displayName || 'คุณครู').slice(0, 120);
      const photoURL = String(user.photoURL || '').slice(0, 500);

      if (!snap.exists) {
        tx.set(userRef, {
          uid: user.uid,
          email,
          displayName,
          photoURL,
          totalUses: 0,
          createdAt: serverTs,
          lastLoginAt: serverTs
        });
      } else {
        const prev = snap.data() || {};
        tx.update(userRef, {
          email,
          displayName,
          photoURL,
          totalUses: typeof prev.totalUses === 'number' ? prev.totalUses : 0,
          lastLoginAt: serverTs
        });
      }
    });
  }

  async function ensureAnonymousSession() {
    if (!auth) return null;
    if (auth.currentUser) return auth.currentUser;
    try {
      const cred = await auth.signInAnonymously();
      return cred.user;
    } catch (err) {
      initMessage = `เชื่อมต่อระบบสถิติไม่สำเร็จ (${err.code || err.message})`;
      notifyAuth();
      return null;
    }
  }

  function subscribeGlobalStats() {
    if (!db) return;
    if (unsubStats) unsubStats();
    unsubStats = db
      .collection('stats_summary')
      .doc('v2_global')
      .onSnapshot(
        (snap) => {
          const data = snap.exists ? snap.data() : null;
          if (typeof onStatsChangeCb === 'function') {
            onStatsChangeCb(data);
          }
        },
        () => {
          if (typeof onStatsChangeCb === 'function') {
            onStatsChangeCb(null);
          }
        }
      );
  }

  async function init(callbacks) {
    onAuthChangeCb = callbacks && callbacks.onAuthChange;
    onStatsChangeCb = callbacks && callbacks.onStatsChange;

    if (isFileProtocol()) {
      initStatus = 'offline';
      initMessage =
        'เปิดจากไฟล์ในเครื่อง (Offline): ใช้ประกอบ Prompt และดูตัวอย่างได้เต็มรูปแบบ (ล็อกอิน Gmail และสถิติจะทำงานเมื่อเปิดผ่านลิงก์เว็บ)';
      notifyAuth();
      return;
    }

    if (!global.firebase || typeof global.firebase.initializeApp !== 'function') {
      initStatus = 'offline';
      initMessage = 'ไม่สามารถโหลด Firebase SDK ได้ (อาจไม่มีอินเทอร์เน็ต) — ยังใช้งานสร้าง Prompt ได้ตามปกติ';
      notifyAuth();
      return;
    }

    try {
      app = global.firebase.apps.length
        ? global.firebase.app()
        : global.firebase.initializeApp(FIREBASE_CONFIG);
      auth = global.firebase.auth();
      db = global.firebase.firestore();
      initStatus = 'ready';

      subscribeGlobalStats();

      auth.onAuthStateChanged(async (user) => {
        if (!user) {
          currentUser = null;
          notifyAuth();
          await ensureAnonymousSession();
          return;
        }
        currentUser = user;
        if (isGoogleUser(user)) {
          try {
            await upsertUserProfile(user);
          } catch (_) {
            // Do not block UI if profile sync retries later
          }
        }
        notifyAuth();
      });
    } catch (err) {
      initStatus = 'error';
      initMessage = `เริ่มต้น Firebase ไม่สำเร็จ: ${err.message}`;
      notifyAuth();
    }
  }

  async function signInWithGmail() {
    if (isFileProtocol()) {
      throw new Error('กรุณาเปิดผ่านลิงก์เว็บไซต์ (GitHub Pages หรือ localhost) เพื่อเข้าสู่ระบบด้วย Gmail');
    }
    if (!auth || !global.firebase) {
      throw new Error('ระบบ Firebase ยังไม่พร้อมใช้งาน');
    }

    const provider = new global.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      let result;
      if (auth.currentUser && auth.currentUser.isAnonymous) {
        try {
          result = await auth.currentUser.linkWithPopup(provider);
        } catch (linkErr) {
          if (
            linkErr.code === 'auth/credential-already-in-use' ||
            linkErr.code === 'auth/email-already-in-use' ||
            linkErr.code === 'auth/provider-already-linked'
          ) {
            result = await auth.signInWithPopup(provider);
          } else {
            throw linkErr;
          }
        }
      } else {
        result = await auth.signInWithPopup(provider);
      }

      if (result && result.user) {
        currentUser = result.user;
        await upsertUserProfile(result.user);
        notifyAuth();
      }
      return result ? result.user : null;
    } catch (err) {
      if (err.code === 'auth/unauthorized-domain') {
        throw new Error(
          `โดเมน "${global.location.hostname}" ยังไม่ได้เพิ่มใน Authorized Domains ของ Firebase Console (Authentication > Settings > Authorized domains)`
        );
      }
      if (err.code === 'auth/popup-closed-by-user') {
        throw new Error('ยกเลิกการเข้าสู่ระบบด้วย Gmail');
      }
      throw err;
    }
  }

  async function signOutUser() {
    if (!auth) return;
    await auth.signOut();
  }

  async function recordUsage(payload) {
    if (!db || !auth || isFileProtocol()) return;
    try {
      const user = auth.currentUser || (await ensureAnonymousSession());
      if (!user) return;

      const serverTs = global.firebase.firestore.FieldValue.serverTimestamp();
      const action = normalizeAction(payload.action);
      const exam = payload.exam;
      const subject = payload.subject;
      const mode = payload.mode;
      const itemFormat = payload.itemFormat || 'auto';
      const isDemo = Boolean(payload.isDemo);
      const hasImage = Boolean(payload.hasImage);

      const logDoc = {
        uid: user.uid,
        authProvider: getAuthProviderName(user),
        userEmail: isGoogleUser(user) ? String(user.email || '').slice(0, 160) : '',
        userName: isGoogleUser(user) ? String(user.displayName || '').slice(0, 120) : '',
        action,
        exam,
        subject,
        mode,
        itemFormat,
        isDemo,
        hasImage,
        createdAt: serverTs
      };

      const logPromise = db.collection('usage_logs').add(logDoc);

      const statsRef = db.collection('stats_summary').doc('v2_global');
      const isCopy = action === 'copy' ? 1 : 0;
      const isAiOpen = action === 'open_ai' ? 1 : 0;
      const isLiveRun = action === 'run_live_ai' ? 1 : 0;

      const statsPromise = db.runTransaction(async (tx) => {
        const snap = await tx.get(statsRef);
        const cur = snap.exists ? snap.data() : {};
        const next = {
          totalEvents: (cur.totalEvents || 0) + 1,
          totalCopies: (cur.totalCopies || 0) + isCopy,
          totalAiOpens: (cur.totalAiOpens || 0) + isAiOpen,
          totalLiveRuns: (cur.totalLiveRuns || 0) + isLiveRun,
          exam_rt_p1: (cur.exam_rt_p1 || 0) + (exam === 'rt_p1' ? 1 : 0),
          exam_nt_p3: (cur.exam_nt_p3 || 0) + (exam === 'nt_p3' ? 1 : 0),
          exam_onet_p6: (cur.exam_onet_p6 || 0) + (exam === 'onet_p6' ? 1 : 0),
          exam_onet_m3: (cur.exam_onet_m3 || 0) + (exam === 'onet_m3' ? 1 : 0),
          exam_onet_m6: (cur.exam_onet_m6 || 0) + (exam === 'onet_m6' ? 1 : 0),
          subj_rt_oral: (cur.subj_rt_oral || 0) + (subject === 'rt_oral' ? 1 : 0),
          subj_rt_comp: (cur.subj_rt_comp || 0) + (subject === 'rt_comp' ? 1 : 0),
          subj_thai: (cur.subj_thai || 0) + (subject === 'thai' ? 1 : 0),
          subj_eng: (cur.subj_eng || 0) + (subject === 'eng' ? 1 : 0),
          subj_math: (cur.subj_math || 0) + (subject === 'math' ? 1 : 0),
          subj_science: (cur.subj_science || 0) + (subject === 'science' ? 1 : 0),
          subj_soc: (cur.subj_soc || 0) + (subject === 'soc' ? 1 : 0),
          mode_decoder: (cur.mode_decoder || 0) + (mode === 'decoder' ? 1 : 0),
          mode_scaffolding: (cur.mode_scaffolding || 0) + (mode === 'scaffolding' ? 1 : 0),
          mode_parallel: (cur.mode_parallel || 0) + (mode === 'parallel' ? 1 : 0),
          mode_remedial: (cur.mode_remedial || 0) + (mode === 'remedial' ? 1 : 0),
          updatedAt: serverTs
        };

        if (!snap.exists) {
          tx.set(statsRef, next);
        } else {
          tx.update(statsRef, next);
        }
      });

      const tasks = [logPromise, statsPromise];
      if (isGoogleUser(user)) {
        const userRef = db.collection('users').doc(user.uid);
        tasks.push(
          userRef.update({
            totalUses: global.firebase.firestore.FieldValue.increment(1),
            lastLoginAt: serverTs
          })
        );
      }

      await Promise.all(tasks);
    } catch (_) {
      // Usage analytics must never block core teacher workflow
    }
  }

  async function fetchMyRecentLogs() {
    if (!db || !currentUser || !isGoogleUser(currentUser)) return [];
    const snap = await db
      .collection('usage_logs')
      .where('uid', '==', currentUser.uid)
      .limit(50)
      .get();

    const rows = [];
    snap.forEach((doc) => {
      rows.push({ id: doc.id, ...doc.data() });
    });

    rows.sort((a, b) => {
      const ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });

    return rows.slice(0, 10);
  }

  global.PISACoach = global.PISACoach || {};
  global.PISACoach.FirebaseService = {
    init,
    signInWithGmail,
    signOutUser,
    recordUsage,
    fetchMyRecentLogs,
    isGoogleUser
  };
})(window);
