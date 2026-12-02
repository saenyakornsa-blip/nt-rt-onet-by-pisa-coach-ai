(function (global) {
  'use strict';

  const HOSTING_DOMAINS = ['pisa-coach-korat.web.app', 'pisa-coach-korat.firebaseapp.com'];
  const SAME_ORIGIN_APP_URL = 'https://pisa-coach-korat.web.app/';

  function isSameAuthOrigin() {
    return Boolean(global.location && HOSTING_DOMAINS.includes(global.location.hostname));
  }

  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDiCVtmtGmUL4c5mJTRepLdR1tbPLaAlWI',
    authDomain: isSameAuthOrigin() ? global.location.hostname : 'pisa-coach-korat.firebaseapp.com',
    projectId: 'pisa-coach-korat',
    storageBucket: 'pisa-coach-korat.firebasestorage.app',
    messagingSenderId: '422157120349',
    appId: '1:422157120349:web:d58ad176d77d7f42ff2eb4'
  };

  const ROOT_ADMIN_EMAIL = 'saenyakorn.sa@gmail.com';

  let app = null;
  let auth = null;
  let db = null;
  let currentUser = null;
  let currentUserProfile = null;
  let isCurrentUserAdmin = false;
  let unsubStats = null;
  let unsubFeedbackStats = null;
  let unsubAppConfig = null;
  let onAuthChangeCb = null;
  let onStatsChangeCb = null;
  let onFeedbackStatsChangeCb = null;
  let onAppConfigChangeCb = null;
  let initStatus = 'pending'; // 'pending' | 'ready' | 'offline' | 'error'
  let initMessage = '';

  function isFileProtocol() {
    return global.location && global.location.protocol === 'file:';
  }

  function isInAppBrowser() {
    const ua = (global.navigator && global.navigator.userAgent) || '';
    return /(Line\/|FBAN|FBAV|FB_IAB|Messenger|Instagram|MicroMessenger|Zoom|; wv\))/i.test(ua);
  }

  function isGoogleUser(user) {
    if (!user || user.isAnonymous) return false;
    return Array.isArray(user.providerData) && user.providerData.some((p) => p.providerId === 'google.com');
  }

  function isRootAdminUser(user) {
    return (
      isGoogleUser(user) &&
      String(user.email || '').toLowerCase() === ROOT_ADMIN_EMAIL &&
      Boolean(user.emailVerified)
    );
  }

  function getAuthProviderName(user) {
    return isGoogleUser(user) ? 'google' : 'anonymous';
  }

  function normalizeAction(rawAction) {
    if (rawAction === 'copy') return 'copy';
    if (rawAction === 'live_run' || rawAction === 'run_live_ai') return 'run_live_ai';
    return 'open_ai';
  }

  function isSuspended() {
    return Boolean(currentUserProfile && currentUserProfile.accountStatus === 'suspended');
  }

  function notifyAuth() {
    if (typeof onAuthChangeCb === 'function') {
      onAuthChangeCb({
        status: initStatus,
        message: initMessage,
        user: currentUser,
        profile: currentUserProfile,
        isGoogle: isGoogleUser(currentUser),
        isAdmin: isCurrentUserAdmin,
        isRootAdmin: isRootAdminUser(currentUser),
        isSuspended: isSuspended(),
        isFile: isFileProtocol(),
        isInApp: isInAppBrowser()
      });
    }
  }

  async function resolveAdminStatus(user, profile) {
    if (!user || !isGoogleUser(user)) return false;
    if (isRootAdminUser(user)) return true;
    if (db) {
      try {
        const roleSnap = await db.collection('admin_roles').doc(user.uid).get();
        if (roleSnap.exists) return true;
      } catch (_) {
        // Ignore if rule forbids or offline
      }
    }
    return Boolean(profile && profile.role === 'admin');
  }

  async function upsertUserProfile(user) {
    if (!db || !user || !isGoogleUser(user)) return null;
    const userRef = db.collection('users').doc(user.uid);
    const serverTs = global.firebase.firestore.FieldValue.serverTimestamp();
    const isRoot = isRootAdminUser(user);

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
          fullName: displayName,
          school: '',
          affiliation: '',
          teachingGrade: '',
          teachingSubject: '',
          teachingHoursPerWeek: 0,
          otherNote: '',
          profileCompleted: false,
          role: isRoot ? 'admin' : 'teacher',
          accountStatus: 'active',
          adminNote: '',
          totalUses: 0,
          createdAt: serverTs,
          lastLoginAt: serverTs,
          updatedAt: serverTs
        });
      } else {
        const prev = snap.data() || {};
        const patch = {
          email,
          displayName,
          photoURL,
          totalUses: typeof prev.totalUses === 'number' ? prev.totalUses : 0,
          lastLoginAt: serverTs
        };
        if (!prev.role) patch.role = isRoot ? 'admin' : 'teacher';
        if (!prev.accountStatus) patch.accountStatus = 'active';
        if (typeof prev.adminNote !== 'string') patch.adminNote = '';
        tx.update(userRef, patch);
      }
    });

    const freshSnap = await userRef.get();
    currentUserProfile = freshSnap.exists ? freshSnap.data() : null;
    isCurrentUserAdmin = await resolveAdminStatus(user, currentUserProfile);
    return currentUserProfile;
  }

  async function refreshCurrentUserProfile() {
    if (!db || !currentUser || !isGoogleUser(currentUser)) return null;
    const snap = await db.collection('users').doc(currentUser.uid).get();
    if (snap.exists) {
      currentUserProfile = snap.data();
      isCurrentUserAdmin = await resolveAdminStatus(currentUser, currentUserProfile);
      notifyAuth();
    }
    return currentUserProfile;
  }

  async function saveMyProfile(input) {
    if (!db || !currentUser || !isGoogleUser(currentUser)) {
      throw new Error('กรุณาเข้าสู่ระบบด้วย Gmail ก่อนบันทึกข้อมูล');
    }
    const serverTs = global.firebase.firestore.FieldValue.serverTimestamp();
    const hoursRaw = Number(input.teachingHoursPerWeek);
    const hoursSafe = Number.isFinite(hoursRaw) ? Math.min(100, Math.max(0, hoursRaw)) : 0;

    const fullName = String(input.fullName || currentUser.displayName || '').trim().slice(0, 120);
    const school = String(input.school || '').trim().slice(0, 160);
    const affiliation = String(input.affiliation || '').trim().slice(0, 120);
    const teachingGrade = String(input.teachingGrade || '').trim().slice(0, 80);
    const teachingSubject = String(input.teachingSubject || '').trim().slice(0, 120);
    const otherNote = String(input.otherNote || '').trim().slice(0, 500);
    const profileCompleted = Boolean(fullName && school && teachingGrade);

    const patch = {
      fullName,
      school,
      affiliation,
      teachingGrade,
      teachingSubject,
      teachingHoursPerWeek: hoursSafe,
      otherNote,
      profileCompleted,
      updatedAt: serverTs
    };

    const userRef = db.collection('users').doc(currentUser.uid);
    await userRef.update(patch);

    const snap = await userRef.get();
    currentUserProfile = snap.exists ? snap.data() : { ...(currentUserProfile || {}), ...patch };
    isCurrentUserAdmin = await resolveAdminStatus(currentUser, currentUserProfile);
    notifyAuth();
    return currentUserProfile;
  }

  async function adminFetchAllUsers() {
    if (!db || !isCurrentUserAdmin) {
      throw new Error('ไม่มีสิทธิ์เข้าถึงข้อมูลสมาชิก');
    }
    const snap = await db.collection('users').limit(500).get();
    const rows = [];
    snap.forEach((doc) => {
      rows.push({ id: doc.id, ...doc.data() });
    });
    rows.sort((a, b) => {
      const ta = a.lastLoginAt && a.lastLoginAt.toMillis ? a.lastLoginAt.toMillis() : 0;
      const tb = b.lastLoginAt && b.lastLoginAt.toMillis ? b.lastLoginAt.toMillis() : 0;
      return tb - ta;
    });
    return rows;
  }

  async function adminFetchAllLogs() {
    if (!db || !isCurrentUserAdmin) {
      throw new Error('ไม่มีสิทธิ์เข้าถึงประวัติระบบ');
    }
    const snap = await db.collection('usage_logs').limit(250).get();
    const rows = [];
    snap.forEach((doc) => {
      rows.push({ id: doc.id, ...doc.data() });
    });
    rows.sort((a, b) => {
      const ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
    return rows.slice(0, 120);
  }

  async function adminUpdateMember(targetUid, updates) {
    if (!db || !isCurrentUserAdmin) {
      throw new Error('ไม่มีสิทธิ์แก้ไขข้อมูลสมาชิก');
    }
    const serverTs = global.firebase.firestore.FieldValue.serverTimestamp();
    const hoursRaw = Number(updates.teachingHoursPerWeek);
    const hoursSafe = Number.isFinite(hoursRaw) ? Math.min(100, Math.max(0, hoursRaw)) : 0;

    const fullName = String(updates.fullName || '').trim().slice(0, 120);
    const school = String(updates.school || '').trim().slice(0, 160);
    const affiliation = String(updates.affiliation || '').trim().slice(0, 120);
    const teachingGrade = String(updates.teachingGrade || '').trim().slice(0, 80);
    const teachingSubject = String(updates.teachingSubject || '').trim().slice(0, 120);
    const otherNote = String(updates.otherNote || '').trim().slice(0, 500);
    const adminNote = String(updates.adminNote || '').trim().slice(0, 500);
    const role = ['teacher', 'supervisor', 'admin'].includes(updates.role) ? updates.role : 'teacher';
    const accountStatus = updates.accountStatus === 'suspended' ? 'suspended' : 'active';
    const profileCompleted = Boolean(fullName && school && teachingGrade);

    const patch = {
      fullName,
      school,
      affiliation,
      teachingGrade,
      teachingSubject,
      teachingHoursPerWeek: hoursSafe,
      otherNote,
      profileCompleted,
      role,
      accountStatus,
      adminNote,
      updatedAt: serverTs
    };

    await db.collection('users').doc(targetUid).update(patch);

    // Sync admin_roles if Root Admin grants or revokes admin role
    if (isRootAdminUser(currentUser) && targetUid !== currentUser.uid) {
      const roleRef = db.collection('admin_roles').doc(targetUid);
      if (role === 'admin') {
        await roleRef.set({
          uid: targetUid,
          email: String(updates.email || '').slice(0, 160),
          grantedBy: currentUser.uid,
          createdAt: serverTs
        });
      } else {
        await roleRef.delete().catch(() => {});
      }
    }

    if (targetUid === currentUser.uid) {
      await refreshCurrentUserProfile();
    }
  }

  async function adminDeleteMember(targetUid) {
    if (!db || !isCurrentUserAdmin) {
      throw new Error('ไม่มีสิทธิ์ลบสมาชิก');
    }
    if (currentUser && targetUid === currentUser.uid) {
      throw new Error('ไม่สามารถลบบัญชีของตัวเองได้');
    }
    await db.collection('users').doc(targetUid).delete();
    if (isRootAdminUser(currentUser)) {
      await db.collection('admin_roles').doc(targetUid).delete().catch(() => {});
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

  function subscribeFeedbackStats() {
    if (!db) return;
    if (unsubFeedbackStats) unsubFeedbackStats();
    unsubFeedbackStats = db
      .collection('stats_summary')
      .doc('feedback_stats')
      .onSnapshot(
        (snap) => {
          const data = snap.exists ? snap.data() : null;
          if (typeof onFeedbackStatsChangeCb === 'function') {
            onFeedbackStatsChangeCb(data);
          }
        },
        () => {
          if (typeof onFeedbackStatsChangeCb === 'function') {
            onFeedbackStatsChangeCb(null);
          }
        }
      );
  }

  function subscribeAppConfig() {
    if (!db) return;
    if (unsubAppConfig) unsubAppConfig();
    unsubAppConfig = db
      .collection('app_config')
      .doc('settings')
      .onSnapshot(
        (snap) => {
          const data = snap.exists ? snap.data() : null;
          if (typeof onAppConfigChangeCb === 'function') {
            onAppConfigChangeCb(data);
          }
        },
        () => {
          if (typeof onAppConfigChangeCb === 'function') {
            onAppConfigChangeCb(null);
          }
        }
      );
  }

  async function init(callbacks) {
    onAuthChangeCb = callbacks && callbacks.onAuthChange;
    onStatsChangeCb = callbacks && callbacks.onStatsChange;
    onFeedbackStatsChangeCb = callbacks && callbacks.onFeedbackStatsChange;
    onAppConfigChangeCb = callbacks && callbacks.onAppConfigChange;

    if (isFileProtocol()) {
      initStatus = 'offline';
      initMessage =
        'เปิดจากไฟล์ในเครื่อง (Offline): กรุณาเปิดผ่านลิงก์เว็บไซต์เพื่อเข้าสู่ระบบด้วย Gmail และปลดล็อกการคัดลอก Prompt';
      notifyAuth();
      return;
    }

    if (!global.firebase || typeof global.firebase.initializeApp !== 'function') {
      initStatus = 'offline';
      initMessage = 'ไม่สามารถโหลดระบบยืนยันตัวตนได้ (กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วโหลดหน้าเว็บใหม่)';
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
      subscribeFeedbackStats();
      subscribeAppConfig();
      auth.getRedirectResult().catch(() => {});

      auth.onAuthStateChanged(async (user) => {
        if (!user || !isGoogleUser(user)) {
          currentUser = null;
          currentUserProfile = null;
          isCurrentUserAdmin = false;
          notifyAuth();
          if (user && user.isAnonymous) {
            try {
              await auth.signOut();
            } catch (_) {
              // Ignore cleanup sign-out failures
            }
          }
          return;
        }

        currentUser = user;
        try {
          await upsertUserProfile(user);
        } catch (_) {
          isCurrentUserAdmin = isRootAdminUser(user);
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
      throw new Error('กรุณาเปิดผ่านลิงก์เว็บไซต์ (https://pisa-coach-korat.web.app) เพื่อเข้าสู่ระบบด้วย Gmail');
    }
    if (isInAppBrowser()) {
      const inAppErr = new Error(
        'เบราว์เซอร์ในแอป (เช่น LINE / Zoom) บล็อกการล็อกอิน Google กรุณากดจุด 3 จุดมุมขวาบนแล้วเลือก "เปิดใน Chrome / Safari" ก่อนเข้าสู่ระบบครับ'
      );
      inAppErr.customCode = 'IN_APP_BROWSER';
      throw inAppErr;
    }
    if (!auth || !global.firebase) {
      throw new Error('ระบบยืนยันตัวตนยังไม่พร้อมใช้งาน กรุณาโหลดหน้าเว็บใหม่อีกครั้ง');
    }

    const provider = new global.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });

    try {
      const result = await auth.signInWithPopup(provider);
      if (result && result.user && isGoogleUser(result.user)) {
        currentUser = result.user;
        await upsertUserProfile(result.user);
        notifyAuth();
        return result.user;
      }
      return null;
    } catch (err) {
      if (err.code === 'auth/popup-blocked') {
        if (isSameAuthOrigin()) {
          await auth.signInWithRedirect(provider);
          return null;
        }
        const blockedErr = new Error(
          'เบราว์เซอร์ของคุณบล็อกหน้าต่างป๊อปอัป Google — กดปุ่ม "สลับไปลิงก์ตรงสำหรับมือถือ" ด้านล่าง หรืออนุญาตป๊อปอัปใน Chrome/Safari แล้วลองใหม่ครับ'
        );
        blockedErr.customCode = 'POPUP_BLOCKED_CROSS_ORIGIN';
        throw blockedErr;
      }
      if (err.code === 'auth/unauthorized-domain') {
        throw new Error(
          `โดเมน "${global.location.hostname}" ยังไม่ได้เพิ่มใน Authorized Domains ของ Firebase Console (Authentication > Settings > Authorized domains)`
        );
      }
      if (err.code === 'auth/popup-closed-by-user' || err.code === 'auth/cancelled-popup-request') {
        throw new Error('ยกเลิกการเข้าสู่ระบบด้วย Gmail');
      }
      throw err;
    }
  }

  async function signOutUser() {
    if (!auth) return;
    currentUser = null;
    currentUserProfile = null;
    isCurrentUserAdmin = false;
    await auth.signOut();
    notifyAuth();
  }

  async function recordUsage(payload) {
    if (!db || !auth || isFileProtocol() || !isGoogleUser(currentUser) || isSuspended()) return;
    try {
      const user = currentUser;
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
        userEmail: String(user.email || '').slice(0, 160),
        userName: String((currentUserProfile && currentUserProfile.fullName) || user.displayName || '').slice(0, 120),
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

      const userRef = db.collection('users').doc(user.uid);
      const userPromise = userRef.update({
        totalUses: global.firebase.firestore.FieldValue.increment(1),
        lastLoginAt: serverTs
      });

      await Promise.all([logPromise, statsPromise, userPromise]);
      if (currentUserProfile) {
        currentUserProfile.totalUses = (currentUserProfile.totalUses || 0) + 1;
      }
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

  async function submitFeedback(payload) {
    if (!db || !currentUser || !isGoogleUser(currentUser)) {
      throw new Error('กรุณาเข้าสู่ระบบด้วย Gmail ก่อนส่งคะแนนและคำแนะนำครับ');
    }
    if (isSuspended()) {
      throw new Error('บัญชีของคุณถูกระงับการใช้งานชั่วคราว');
    }
    const rating = parseInt(payload.rating, 10);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error('กรุณาเลือกคะแนนดาว 1 ถึง 5 ดาว');
    }
    const allowedMoods = ['love', 'easy', 'idea', 'confused', 'feature'];
    const mood = allowedMoods.includes(payload.mood) ? payload.mood : 'love';
    const comment = String(payload.comment || '').trim().slice(0, 1000);
    const appVersion = String(payload.appVersion || 'v3.0.0').slice(0, 60);
    const serverTs = global.firebase.firestore.FieldValue.serverTimestamp();

    const docData = {
      uid: currentUser.uid,
      userEmail: String(currentUser.email || '').slice(0, 200),
      userName: String((currentUserProfile && currentUserProfile.fullName) || currentUser.displayName || 'คุณครู').slice(0, 120),
      school: String((currentUserProfile && currentUserProfile.school) || '').slice(0, 160),
      rating,
      mood,
      comment,
      appVersion,
      status: 'new',
      adminReply: '',
      createdAt: serverTs,
      updatedAt: serverTs
    };

    const addPromise = db.collection('app_feedback').add(docData);

    const fbStatsRef = db.collection('stats_summary').doc('feedback_stats');
    const statsPromise = db.runTransaction(async (tx) => {
      const snap = await tx.get(fbStatsRef);
      const cur = snap.exists ? snap.data() : {};
      const next = {
        totalReviews: (cur.totalReviews || 0) + 1,
        ratingSum: (cur.ratingSum || 0) + rating,
        star_1: (cur.star_1 || 0) + (rating === 1 ? 1 : 0),
        star_2: (cur.star_2 || 0) + (rating === 2 ? 1 : 0),
        star_3: (cur.star_3 || 0) + (rating === 3 ? 1 : 0),
        star_4: (cur.star_4 || 0) + (rating === 4 ? 1 : 0),
        star_5: (cur.star_5 || 0) + (rating === 5 ? 1 : 0),
        mood_love: (cur.mood_love || 0) + (mood === 'love' ? 1 : 0),
        mood_easy: (cur.mood_easy || 0) + (mood === 'easy' ? 1 : 0),
        mood_idea: (cur.mood_idea || 0) + (mood === 'idea' ? 1 : 0),
        mood_confused: (cur.mood_confused || 0) + (mood === 'confused' ? 1 : 0),
        mood_feature: (cur.mood_feature || 0) + (mood === 'feature' ? 1 : 0),
        updatedAt: serverTs
      };
      if (!snap.exists) {
        tx.set(fbStatsRef, next);
      } else {
        tx.update(fbStatsRef, next);
      }
    });

    await Promise.all([addPromise, statsPromise]);
  }

  async function fetchMyFeedback() {
    if (!db || !currentUser || !isGoogleUser(currentUser)) return [];
    const snap = await db
      .collection('app_feedback')
      .where('uid', '==', currentUser.uid)
      .limit(20)
      .get();
    const rows = [];
    snap.forEach((doc) => rows.push({ id: doc.id, ...doc.data() }));
    rows.sort((a, b) => {
      const ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
    return rows.slice(0, 5);
  }

  async function adminFetchAllFeedback() {
    if (!db || !isCurrentUserAdmin) {
      throw new Error('ไม่มีสิทธิ์เข้าถึงข้อมูลข้อเสนอแนะ');
    }
    const snap = await db.collection('app_feedback').limit(250).get();
    const rows = [];
    snap.forEach((doc) => rows.push({ id: doc.id, ...doc.data() }));
    rows.sort((a, b) => {
      const ta = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
    return rows;
  }

  async function adminUpdateFeedback(feedbackId, updates) {
    if (!db || !isCurrentUserAdmin) {
      throw new Error('ไม่มีสิทธิ์อัปเดตสถานะข้อเสนอแนะ');
    }
    const status = ['new', 'reviewed', 'planned'].includes(updates.status) ? updates.status : 'reviewed';
    const adminReply = String(updates.adminReply || '').trim().slice(0, 500);
    const serverTs = global.firebase.firestore.FieldValue.serverTimestamp();
    await db.collection('app_feedback').doc(feedbackId).update({
      status,
      adminReply,
      updatedAt: serverTs
    });
  }

  async function adminDeleteFeedback(feedbackId) {
    if (!db || !isCurrentUserAdmin) {
      throw new Error('ไม่มีสิทธิ์ลบข้อเสนอแนะ');
    }
    await db.collection('app_feedback').doc(feedbackId).delete();
  }

  async function adminSaveAppConfig(cfg) {
    if (!db || !isCurrentUserAdmin || !currentUser) {
      throw new Error('ไม่มีสิทธิ์แก้ไขการตั้งค่าระบบ');
    }
    const serverTs = global.firebase.firestore.FieldValue.serverTimestamp();
    const announcementType = ['info', 'warning', 'success'].includes(cfg.announcementType) ? cfg.announcementType : 'info';
    await db.collection('app_config').doc('settings').set({
      announcementEnabled: Boolean(cfg.announcementEnabled),
      announcementText: String(cfg.announcementText || '').trim().slice(0, 400),
      announcementType,
      updatedBy: currentUser.uid,
      updatedByEmail: String(currentUser.email || '').slice(0, 200),
      updatedAt: serverTs
    });
  }

  global.PISACoach = global.PISACoach || {};
  global.PISACoach.FirebaseService = {
    init,
    signInWithGmail,
    signOutUser,
    recordUsage,
    fetchMyRecentLogs,
    saveMyProfile,
    refreshCurrentUserProfile,
    submitFeedback,
    fetchMyFeedback,
    adminFetchAllUsers,
    adminFetchAllLogs,
    adminFetchAllFeedback,
    adminUpdateFeedback,
    adminDeleteFeedback,
    adminSaveAppConfig,
    adminUpdateMember,
    adminDeleteMember,
    isGoogleUser,
    isInAppBrowser,
    isFileProtocol,
    isSameAuthOrigin,
    SAME_ORIGIN_APP_URL
  };
})(window);
