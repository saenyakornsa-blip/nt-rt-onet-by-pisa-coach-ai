(function () {
  'use strict';

  const {
    APP_VERSION,
    FORMAT_LABELS,
    ALLOWED_FORMATS,
    EXAMS,
    SUBJECT_META,
    BLUEPRINTS,
    PEDAGOGY_STRATEGIES,
    getAllowedStrategyIds,
    getRecommendedStrategyId,
    getFollowupPrompts,
    buildPrompt,
    DEMO_ITEMS,
    FirebaseService
  } = window.PISACoach;

  const ACTION_LABELS = {
    copy: '📋 คัดลอก Prompt',
    open_ai: '✨ เปิดต่อใน AI',
    run_live_ai: '⚡ รันสด API',
    open_gemini: '✨ เปิด Gemini',
    open_chatgpt: '💬 เปิด ChatGPT',
    open_claude: '🧠 เปิด Claude',
    live_run: '⚡ รันสด API'
  };

  const MODE_LABELS = {
    decoder: '🎯 ถอดรหัสคะแนน',
    scaffolding: '💬 คำถามนำคิด',
    parallel: '🔄 โจทย์คู่ขนาน',
    remedial: '🛠️ ซ่อมเสริม'
  };

  const ROLE_LABELS = {
    teacher: 'ครูผู้สอน',
    supervisor: 'ศึกษานิเทศก์',
    admin: 'ผู้ดูแลระบบ (Admin)'
  };

  const STAR_LABELS = {
    1: '1 ดาว · ต้องปรับปรุงเร่งด่วน',
    2: '2 ดาว · พอใช้ ควรพัฒนาเพิ่ม',
    3: '3 ดาว · ดี ใช้งานได้',
    4: '4 ดาว · ดีมาก เป็นประโยชน์',
    5: '5 ดาว · ยอดเยี่ยม ประทับใจมาก'
  };

  const MOOD_LABELS = {
    love: '😍 ประทับใจมาก',
    easy: '👍 ใช้งานง่าย',
    idea: '💡 ได้ไอเดียสอน',
    confused: '🤔 ยังมีจุดสงสัย',
    feature: '🛠️ ขอเพิ่มฟีเจอร์'
  };

  const FB_STATUS_LABELS = {
    new: 'ใหม่ (รอตรวจ)',
    reviewed: 'รับทราบแล้ว',
    planned: 'นำไปพัฒนาแล้ว'
  };

  const ADMIN_VIEW_TITLES = {
    overview: '📊 ภาพรวมระบบและสถิติผู้ใช้งาน',
    members: '👥 จัดการสมาชิกและสิทธิ์ผู้ใช้งาน',
    feedback: '⭐ คำแนะนำ อีโมติคอน และคะแนนรีวิวแอป',
    logs: '📜 ประวัติการใช้งานระบบทั้งหมด (Audit Logs)',
    settings: '⚙️ ตั้งค่าระบบและประกาศหน้าเว็บ'
  };

  const MEMBERS_PAGE_SIZE = 15;
  const LOGS_PAGE_SIZE = 20;

  const state = {
    exam: 'onet_p6',
    subject: 'thai',
    mode: 'decoder',
    itemFormat: 'auto',
    pedagogy: '',
    isCustomPedagogy: false,
    blueprint: '',
    question: '',
    hasImage: false,
    isDemoLoaded: false,
    isCustomText: false,
    liveChatHistory: [],
    feedbackRating: 5,
    feedbackMood: 'love',
    feedbackStats: null,
    appConfig: null,
    adminActiveView: 'overview',
    adminMembers: [],
    adminLogs: [],
    adminFeedbacks: [],
    membersPage: 1,
    logsPage: 1,
    authState: {
      status: 'pending',
      message: '',
      user: null,
      profile: null,
      isGoogle: false,
      isAdmin: false,
      isRootAdmin: false,
      isSuspended: false,
      isFile: window.location && window.location.protocol === 'file:',
      isInApp: /(Line\/|FBAN|FBAV|FB_IAB|Messenger|Instagram|MicroMessenger|Zoom|; wv\))/i.test(
        (navigator && navigator.userAgent) || ''
      )
    }
  };

  const els = {
    globalAnnouncementBanner: document.getElementById('global-announcement-banner'),
    globalAnnouncementText: document.getElementById('global-announcement-text'),
    teacherWorkspaceView: document.getElementById('teacher-workspace-view'),
    authStatusPill: document.getElementById('auth-status-pill'),
    btnGmailLogin: document.getElementById('btn-gmail-login'),
    userBadge: document.getElementById('user-badge'),
    userAvatar: document.getElementById('user-avatar'),
    userNameLabel: document.getElementById('user-name-label'),
    userRoleTag: document.getElementById('user-role-tag'),
    btnOpenProfile: document.getElementById('btn-open-profile'),
    btnGmailLogout: document.getElementById('btn-gmail-logout'),
    btnOpenAdmin: document.getElementById('btn-open-admin'),
    btnPresenter: document.getElementById('btn-presenter'),
    btnHowto: document.getElementById('btn-howto'),
    btnCloseHowto: document.getElementById('btn-close-howto'),
    howtoBanner: document.getElementById('howto-banner'),
    profileNudgeBanner: document.getElementById('profile-nudge-banner'),
    btnNudgeFillProfile: document.getElementById('btn-nudge-fill-profile'),
    examBtns: document.querySelectorAll('[data-exam]'),
    examMetaNote: document.getElementById('exam-meta-note'),
    subjectGrid: document.getElementById('subject-grid'),
    modeBtns: document.querySelectorAll('[data-mode]'),
    selectItemFormat: document.getElementById('select-item-format'),
    selectPedagogy: document.getElementById('select-pedagogy'),
    btnResetPedagogy: document.getElementById('btn-reset-pedagogy'),
    pedagogyCompassBox: document.getElementById('pedagogy-compass-box'),
    btnLoadDemo: document.getElementById('btn-load-demo'),
    demoBadgeLabel: document.getElementById('demo-badge-label'),
    blueprintSummary: document.getElementById('blueprint-summary'),
    selectBlueprintStrand: document.getElementById('select-blueprint-strand'),
    demoNotice: document.getElementById('demo-notice'),
    inputBlueprint: document.getElementById('input-blueprint'),
    inputQuestion: document.getElementById('input-question'),
    btnClearInputs: document.getElementById('btn-clear-inputs'),
    checkHasImage: document.getElementById('check-has-image'),
    promptGateWrap: document.getElementById('prompt-gate-wrap'),
    authGateOverlay: document.getElementById('auth-gate-overlay'),
    authGateEnvNote: document.getElementById('auth-gate-env-note'),
    btnGateGmailLogin: document.getElementById('btn-gate-gmail-login'),
    promptOutput: document.getElementById('prompt-output'),
    promptCharCount: document.getElementById('prompt-char-count'),
    btnCopyPrompt: document.getElementById('btn-copy-prompt'),
    btnOpenGemini: document.getElementById('btn-open-gemini'),
    btnOpenChatgpt: document.getElementById('btn-open-chatgpt'),
    btnOpenClaude: document.getElementById('btn-open-claude'),
    followupList: document.getElementById('followup-list'),
    copyFeedback: document.getElementById('copy-feedback'),
    tabShowcase: document.getElementById('tab-showcase'),
    tabProfile: document.getElementById('tab-profile'),
    tabLive: document.getElementById('tab-live'),
    panelShowcase: document.getElementById('panel-showcase'),
    panelProfile: document.getElementById('panel-profile'),
    panelLive: document.getElementById('panel-live'),
    showcaseContent: document.getElementById('showcase-content'),
    profileGuestBox: document.getElementById('profile-guest-box'),
    btnProfileGmailLogin: document.getElementById('btn-profile-gmail-login'),
    profileMemberBox: document.getElementById('profile-member-box'),
    profileAvatar: document.getElementById('profile-avatar'),
    profileGoogleName: document.getElementById('profile-google-name'),
    profileGoogleEmail: document.getElementById('profile-google-email'),
    profileRoleBadge: document.getElementById('profile-role-badge'),
    profileStatusBadge: document.getElementById('profile-status-badge'),
    profileTotalUses: document.getElementById('profile-total-uses'),
    profileForm: document.getElementById('profile-form'),
    profileFullname: document.getElementById('profile-fullname'),
    profileSchool: document.getElementById('profile-school'),
    profileAffiliation: document.getElementById('profile-affiliation'),
    profileGrade: document.getElementById('profile-grade'),
    profileSubject: document.getElementById('profile-subject'),
    profileHours: document.getElementById('profile-hours'),
    profileOtherNote: document.getElementById('profile-other-note'),
    btnSaveProfile: document.getElementById('btn-save-profile'),
    profileSaveStatus: document.getElementById('profile-save-status'),
    btnRefreshHistory: document.getElementById('btn-refresh-history'),
    myHistoryContent: document.getElementById('my-history-content'),
    inputApiKey: document.getElementById('input-api-key'),
    inputModelName: document.getElementById('input-model-name'),
    btnRunLive: document.getElementById('btn-run-live'),
    btnLiveReset: document.getElementById('btn-live-reset'),
    liveStatus: document.getElementById('live-status'),
    liveChatThread: document.getElementById('live-chat-thread'),
    liveFollowupBar: document.getElementById('live-followup-bar'),
    liveFollowupChips: document.getElementById('live-followup-chips'),
    inputLiveFollowup: document.getElementById('input-live-followup'),
    btnLiveSendFollowup: document.getElementById('btn-live-send-followup'),
    // Feedback & Rating Widget
    publicRatingAvg: document.getElementById('public-rating-avg'),
    publicRatingCount: document.getElementById('public-rating-count'),
    feedbackForm: document.getElementById('feedback-form'),
    starBtns: document.querySelectorAll('[data-star]'),
    feedbackRatingLabel: document.getElementById('feedback-rating-label'),
    moodBtns: document.querySelectorAll('[data-mood]'),
    emojiChips: document.querySelectorAll('[data-emoji]'),
    feedbackComment: document.getElementById('feedback-comment'),
    btnSubmitFeedback: document.getElementById('btn-submit-feedback'),
    btnFeedbackGmailLogin: document.getElementById('btn-feedback-gmail-login'),
    feedbackStatus: document.getElementById('feedback-status'),
    publicMoodPills: document.getElementById('public-mood-pills'),
    myFeedbackWrap: document.getElementById('my-feedback-wrap'),
    myFeedbackList: document.getElementById('my-feedback-list'),
    // Bottom usage statistics section
    statsStatusBanner: document.getElementById('stats-status-banner'),
    statTotalEvents: document.getElementById('stat-total-events'),
    statTotalCopies: document.getElementById('stat-total-copies'),
    statTotalAi: document.getElementById('stat-total-ai'),
    statTotalLive: document.getElementById('stat-total-live'),
    statsExamBars: document.getElementById('stats-exam-bars'),
    statsSubjectBars: document.getElementById('stats-subject-bars'),
    statsModeBars: document.getElementById('stats-mode-bars'),
    // Full-System Admin Console Shell
    adminSection: document.getElementById('admin-section'),
    adminNavBtns: document.querySelectorAll('[data-admin-view]'),
    adminViewTitle: document.getElementById('admin-view-title'),
    adminStatusBanner: document.getElementById('admin-status-banner'),
    btnAdminRefresh: document.getElementById('btn-admin-refresh'),
    btnAdminExportUsers: document.getElementById('btn-admin-export-users'),
    btnAdminExportFeedback: document.getElementById('btn-admin-export-feedback'),
    btnAdminClose: document.getElementById('btn-admin-close'),
    adminMemberCount: document.getElementById('admin-member-count'),
    adminFbNewBadge: document.getElementById('admin-fb-new-badge'),
    adminViewOverview: document.getElementById('admin-view-overview'),
    adminViewMembers: document.getElementById('admin-view-members'),
    adminViewFeedback: document.getElementById('admin-view-feedback'),
    adminViewLogs: document.getElementById('admin-view-logs'),
    adminViewSettings: document.getElementById('admin-view-settings'),
    adminKpiTotal: document.getElementById('admin-kpi-total'),
    adminKpiCompleted: document.getElementById('admin-kpi-completed'),
    adminKpiActive: document.getElementById('admin-kpi-active'),
    adminKpiAvgHours: document.getElementById('admin-kpi-avg-hours'),
    adminKpiUses: document.getElementById('admin-kpi-uses'),
    adminKpiRating: document.getElementById('admin-kpi-rating'),
    adminOvRatings: document.getElementById('admin-ov-ratings'),
    adminOvAffiliations: document.getElementById('admin-ov-affiliations'),
    adminOvGrades: document.getElementById('admin-ov-grades'),
    adminSearchInput: document.getElementById('admin-search-input'),
    adminFilterGrade: document.getElementById('admin-filter-grade'),
    adminFilterRole: document.getElementById('admin-filter-role'),
    adminFilterStatus: document.getElementById('admin-filter-status'),
    adminSortMembers: document.getElementById('admin-sort-members'),
    adminMembersTbody: document.getElementById('admin-members-tbody'),
    adminMembersPageInfo: document.getElementById('admin-members-page-info'),
    btnMembersPrev: document.getElementById('btn-members-prev'),
    btnMembersNext: document.getElementById('btn-members-next'),
    adminFbSearch: document.getElementById('admin-fb-search'),
    adminFbFilterStar: document.getElementById('admin-fb-filter-star'),
    adminFbFilterMood: document.getElementById('admin-fb-filter-mood'),
    adminFbFilterStatus: document.getElementById('admin-fb-filter-status'),
    adminFeedbackList: document.getElementById('admin-feedback-list'),
    adminLogSearch: document.getElementById('admin-log-search'),
    adminLogFilterExam: document.getElementById('admin-log-filter-exam'),
    btnAdminExportLogs: document.getElementById('btn-admin-export-logs'),
    adminLogsTbody: document.getElementById('admin-logs-tbody'),
    adminLogsPageInfo: document.getElementById('admin-logs-page-info'),
    btnLogsPrev: document.getElementById('btn-logs-prev'),
    btnLogsNext: document.getElementById('btn-logs-next'),
    adminConfigForm: document.getElementById('admin-config-form'),
    cfgAnnouncementEnabled: document.getElementById('cfg-announcement-enabled'),
    cfgAnnouncementType: document.getElementById('cfg-announcement-type'),
    cfgAnnouncementText: document.getElementById('cfg-announcement-text'),
    btnSaveConfig: document.getElementById('btn-save-config'),
    adminConfigStatus: document.getElementById('admin-config-status'),
    adminSysVersion: document.getElementById('admin-sys-version'),
    adminRolesList: document.getElementById('admin-roles-list'),
    // Edit Member Modal
    adminEditModal: document.getElementById('admin-edit-modal'),
    btnAdminCloseModal: document.getElementById('btn-admin-close-modal'),
    adminEditEmailLabel: document.getElementById('admin-edit-email-label'),
    adminEditForm: document.getElementById('admin-edit-form'),
    editUid: document.getElementById('edit-uid'),
    editFullname: document.getElementById('edit-fullname'),
    editSchool: document.getElementById('edit-school'),
    editAffiliation: document.getElementById('edit-affiliation'),
    editGrade: document.getElementById('edit-grade'),
    editSubject: document.getElementById('edit-subject'),
    editHours: document.getElementById('edit-hours'),
    editRole: document.getElementById('edit-role'),
    editStatus: document.getElementById('edit-status'),
    editOtherNote: document.getElementById('edit-other-note'),
    editAdminNote: document.getElementById('edit-admin-note'),
    adminModalStatus: document.getElementById('admin-modal-status'),
    btnAdminDeleteMember: document.getElementById('btn-admin-delete-member'),
    btnAdminCancelModal: document.getElementById('btn-admin-cancel-modal'),
    btnAdminSaveMember: document.getElementById('btn-admin-save-member'),
    appVersionBadge: document.getElementById('app-version-badge')
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatInlineMarkdown(escapedText) {
    return escapedText
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  }

  function renderSafeMarkdown(text) {
    const lines = String(text || '').split(/\r?\n/);
    const html = [];
    let listType = null;
    function closeList() {
      if (listType) {
        html.push(listType === 'ul' ? '</ul>' : '</ol>');
        listType = null;
      }
    }
    lines.forEach((rawLine) => {
      const trimmed = rawLine.trimEnd().trim();
      if (!trimmed) {
        closeList();
        return;
      }
      if (trimmed.startsWith('### ')) {
        closeList();
        html.push(`<h4>${formatInlineMarkdown(escapeHtml(trimmed.slice(4)))}</h4>`);
        return;
      }
      if (trimmed.startsWith('## ')) {
        closeList();
        html.push(`<h3>${formatInlineMarkdown(escapeHtml(trimmed.slice(3)))}</h3>`);
        return;
      }
      const ulMatch = trimmed.match(/^[-•]\s+(.+)$/);
      if (ulMatch) {
        if (listType !== 'ul') {
          closeList();
          html.push('<ul>');
          listType = 'ul';
        }
        html.push(`<li>${formatInlineMarkdown(escapeHtml(ulMatch[1]))}</li>`);
        return;
      }
      const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
      if (olMatch) {
        if (listType !== 'ol') {
          closeList();
          html.push('<ol>');
          listType = 'ol';
        }
        html.push(`<li>${formatInlineMarkdown(escapeHtml(olMatch[1]))}</li>`);
        return;
      }
      closeList();
      html.push(`<p>${formatInlineMarkdown(escapeHtml(trimmed))}</p>`);
    });
    closeList();
    return html.join('\n');
  }

  function formatTimestamp(ts) {
    if (!ts || typeof ts.toDate !== 'function') return 'เมื่อสักครู่';
    return ts.toDate().toLocaleString('th-TH', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getBlueprintKey() {
    return `${state.exam}:${state.subject}`;
  }

  function setActiveButtons(nodeList, attrName, activeValue) {
    nodeList.forEach((btn) => {
      const isMatch = btn.getAttribute(attrName) === activeValue;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-checked', isMatch ? 'true' : 'false');
    });
  }

  function renderSubjectsForExam() {
    const examInfo = EXAMS[state.exam];
    if (!examInfo) return;
    if (!examInfo.subjects.includes(state.subject)) {
      state.subject = examInfo.subjects[0];
    }
    els.examMetaNote.textContent = `${examInfo.fullLabel} (${examInfo.examDateNote})`;

    els.subjectGrid.innerHTML = '';
    examInfo.subjects.forEach((subjId) => {
      const meta = SUBJECT_META[subjId];
      if (!meta) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-card subject-btn${subjId === state.subject ? ' active' : ''}`;
      btn.setAttribute('data-subject', subjId);
      btn.setAttribute('aria-checked', subjId === state.subject ? 'true' : 'false');
      btn.innerHTML = `<span class="choice-title">${escapeHtml(meta.icon)} ${escapeHtml(meta.shortLabel)}</span>`;
      btn.addEventListener('click', () => {
        if (state.subject === subjId) return;
        state.subject = subjId;
        state.isCustomPedagogy = false;
        if (state.isDemoLoaded && !state.isCustomText) {
          loadMatchingDemo();
        } else {
          syncItemFormatSelector();
          syncBlueprintPicker(true);
          syncItemFormatSelector();
          syncPedagogySelector();
          renderAll();
        }
      });
      els.subjectGrid.appendChild(btn);
    });
  }

  function syncBlueprintPicker(applyDefaultStrand) {
    const bp = BLUEPRINTS[getBlueprintKey()];
    if (!bp) {
      els.blueprintSummary.textContent = '';
      els.selectBlueprintStrand.innerHTML = '<option value="">-- พิมพ์ตัวชี้วัดเอง --</option>';
      return;
    }
    els.blueprintSummary.textContent = `📘 โครงสร้างข้อสอบ 2569: ${bp.summary}`;
    const optionsHtml = [
      '<option value="">-- เลือกสาระ / ตัวชี้วัดจาก Test Blueprint 2569 --</option>',
      ...bp.strands.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.label)}</option>`)
    ];
    els.selectBlueprintStrand.innerHTML = optionsHtml.join('');

    const matched = bp.strands.find((s) => s.text === state.blueprint);
    if (matched) {
      els.selectBlueprintStrand.value = matched.id;
    } else if (applyDefaultStrand && !state.isCustomText && bp.strands.length) {
      const first = bp.strands[0];
      els.selectBlueprintStrand.value = first.id;
      state.blueprint = first.text;
      els.inputBlueprint.value = first.text;
      if (first.format) {
        state.itemFormat = first.format;
      }
    } else {
      els.selectBlueprintStrand.value = '';
    }
  }

  function syncItemFormatSelector() {
    if (!els.selectItemFormat || !ALLOWED_FORMATS || !FORMAT_LABELS) return;
    const key = getBlueprintKey();
    const bp = BLUEPRINTS[key];
    const allowed = ALLOWED_FORMATS[key] || ['mc'];
    const options = ['auto', ...allowed];

    els.selectItemFormat.innerHTML = options
      .map((fmt) => `<option value="${escapeHtml(fmt)}">${escapeHtml(FORMAT_LABELS[fmt] || fmt)}</option>`)
      .join('');

    if (!options.includes(state.itemFormat)) {
      state.itemFormat = bp && bp.defaultFormat && options.includes(bp.defaultFormat) ? bp.defaultFormat : allowed[0];
    }
    els.selectItemFormat.value = state.itemFormat;
  }

  function syncPedagogySelector() {
    if (!PEDAGOGY_STRATEGIES || !els.selectPedagogy) return;
    const allowedIds = getAllowedStrategyIds(state.subject);
    const recId = getRecommendedStrategyId(state.exam, state.subject, state.mode, state.itemFormat);

    if (!state.isCustomPedagogy || !allowedIds.includes(state.pedagogy)) {
      state.pedagogy = allowedIds.includes(recId) ? recId : allowedIds[0];
    }

    const list = allowedIds
      .map((id) => PEDAGOGY_STRATEGIES[id])
      .filter(Boolean)
      .sort((a, b) => (a.id === recId ? -1 : b.id === recId ? 1 : 0));

    els.selectPedagogy.innerHTML = list
      .map((s) => {
        const prefix = s.id === recId ? '✨ แนะนำ: ' : '';
        return `<option value="${escapeHtml(s.id)}">${escapeHtml(prefix + s.label)}</option>`;
      })
      .join('');
    els.selectPedagogy.value = state.pedagogy;

    const current = PEDAGOGY_STRATEGIES[state.pedagogy] || list[0];
    if (els.pedagogyCompassBox && current) {
      els.pedagogyCompassBox.innerHTML = `🧭 <strong>แก่นวิธีสอน:</strong> ${escapeHtml(current.compassNote)}`;
    }
  }

  function renderFollowupCards() {
    if (!els.followupList || !getFollowupPrompts) return;
    const items = getFollowupPrompts(state);
    els.followupList.innerHTML = items
      .map((item) =>
        [
          `<button type="button" class="followup-card" data-followup-id="${escapeHtml(item.id)}">`,
          `<span class="followup-badge">${escapeHtml(item.badge)}</span>`,
          `<span class="followup-title">${escapeHtml(item.title)}</span>`,
          '</button>'
        ].join('')
      )
      .join('');

    els.followupList.querySelectorAll('[data-followup-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!requireGmailOrWarn()) return;
        const target = items.find((x) => x.id === btn.getAttribute('data-followup-id'));
        if (!target) return;
        const ok = await copyTextToClipboard(target.prompt);
        if (ok) {
          trackAction('copy');
          showFeedback(`คัดลอก "${target.badge}" แล้ว! นำไปวางถามต่อในแชท AI เดิมได้เลยครับ`, false);
        } else {
          showFeedback('ไม่สามารถคัดลอกข้อความอัตโนมัติได้ กรุณาลองใหม่อีกครั้ง', true);
        }
      });
    });
  }

  function loadMatchingDemo() {
    renderSubjectsForExam();
    const key = getBlueprintKey();
    const item = DEMO_ITEMS[key];
    const bp = BLUEPRINTS[key];
    if (!item) return;

    state.blueprint = item.blueprint;
    state.question = item.question;
    state.hasImage = Boolean(item.hasImage);
    state.itemFormat = item.itemFormat || (bp && bp.defaultFormat) || 'auto';
    state.isDemoLoaded = true;
    state.isCustomText = false;
    state.isCustomPedagogy = false;

    els.inputBlueprint.value = state.blueprint;
    els.inputQuestion.value = state.question;
    els.checkHasImage.checked = state.hasImage;
    syncItemFormatSelector();
    els.demoNotice.classList.remove('hidden');

    syncBlueprintPicker(false);
    syncPedagogySelector();
    renderAll();
  }

  function renderShowcase() {
    const item = DEMO_ITEMS[getBlueprintKey()];
    if (state.isDemoLoaded && item && item.outputs && item.outputs[state.mode]) {
      const headerHtml = `<h3>${escapeHtml(item.title)}</h3>`;
      els.showcaseContent.innerHTML = headerHtml + renderSafeMarkdown(item.outputs[state.mode]);
      return;
    }
    els.showcaseContent.innerHTML = [
      '<div class="showcase-empty">',
      '<p><strong>คุณกำลังใช้โจทย์ที่วางเอง</strong> — กดปุ่ม <strong>📋 คัดลอก Prompt</strong> หรือกดเปิดใน <strong>Gemini / ChatGPT / Claude</strong> ด้านบนเพื่อดูผลวิเคราะห์จริงสำหรับโจทย์ข้อนี้</p>',
      '<p>หากต้องการดูตัวอย่างผลลัพธ์สำเร็จรูปสำหรับสาธิตในที่ประชุม กดปุ่ม <strong>⚡ โหลดตัวอย่างจำลอง</strong> ด้านซ้ายได้ทันทีครับ</p>',
      '</div>'
    ].join('');
  }

  function renderAll() {
    setActiveButtons(els.examBtns, 'data-exam', state.exam);
    setActiveButtons(els.subjectGrid.querySelectorAll('[data-subject]'), 'data-subject', state.subject);
    setActiveButtons(els.modeBtns, 'data-mode', state.mode);

    const examShort = EXAMS[state.exam] ? EXAMS[state.exam].label : state.exam;
    const subjShort = SUBJECT_META[state.subject] ? SUBJECT_META[state.subject].shortLabel : state.subject;
    els.demoBadgeLabel.textContent = `${examShort} · ${subjShort}`;

    const promptText = buildPrompt({
      ...state,
      teacherProfile: state.authState ? state.authState.profile : null
    });
    els.promptOutput.textContent = promptText;
    els.promptCharCount.textContent = `${promptText.length.toLocaleString('th-TH')} ตัวอักษร`;

    renderFollowupCards();
    renderShowcase();
  }

  let feedbackTimer = null;
  function showFeedback(message, isError) {
    els.copyFeedback.textContent = message;
    els.copyFeedback.style.color = isError ? '#b91c1c' : '#15803d';
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
      els.copyFeedback.textContent = '';
    }, 5000);
  }

  function isUnlocked() {
    return Boolean(state.authState && state.authState.isGoogle && state.authState.user && !state.authState.isSuspended);
  }

  function requireGmailOrWarn() {
    if (isUnlocked()) return true;
    if (state.authState && state.authState.isSuspended) {
      showFeedback('บัญชีของคุณถูกระงับการใช้งานชั่วคราว กรุณาติดต่อผู้ดูแลระบบ (ศธจ.นครราชสีมา)', true);
      return false;
    }
    showFeedback('กรุณาเข้าสู่ระบบด้วย Gmail ด้านบนขวาหรือปุ่มปลดล็อกก่อนคัดลอกและส่งต่อ Prompt ครับ', true);
    if (els.authGateOverlay) {
      els.authGateOverlay.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return false;
  }

  function trackAction(action) {
    if (!FirebaseService) return;
    FirebaseService.recordUsage({
      action,
      exam: state.exam,
      subject: state.subject,
      mode: state.mode,
      itemFormat: state.itemFormat,
      isDemo: state.isDemoLoaded,
      hasImage: state.hasImage
    }).then(() => {
      if (state.authState.isGoogle) {
        if (state.authState.profile) {
          els.profileTotalUses.textContent = (state.authState.profile.totalUses || 0).toLocaleString('th-TH');
        }
        refreshMyHistory();
      }
    });
  }

  async function copyTextToClipboard(text) {
    if (!isUnlocked()) return false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const helper = document.createElement('textarea');
        helper.value = text;
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        document.execCommand('copy');
        document.body.removeChild(helper);
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  async function copyPromptToClipboard() {
    return copyTextToClipboard(els.promptOutput.textContent);
  }

  async function openInAiProvider(provider) {
    if (!requireGmailOrWarn()) return;
    const text = els.promptOutput.textContent;
    const copied = await copyPromptToClipboard();
    const encoded = encodeURIComponent(text);

    let url = 'https://gemini.google.com/app';
    let label = 'Gemini';
    if (provider === 'chatgpt') {
      label = 'ChatGPT';
      url = encoded.length <= 3500 ? `https://chatgpt.com/?q=${encoded}` : 'https://chatgpt.com/';
    } else if (provider === 'claude') {
      label = 'Claude';
      url = encoded.length <= 3500 ? `https://claude.ai/new?q=${encoded}` : 'https://claude.ai/new';
    }

    trackAction('open_ai');
    window.open(url, '_blank', 'noopener,noreferrer');

    if (copied) {
      const pasteHint =
        provider === 'gemini' || encoded.length > 3500
          ? `คัดลอก Prompt แล้ว และกำลังเปิด ${label} — กดวาง (Ctrl+V) ในช่องแชทได้เลยครับ`
          : `คัดลอก Prompt และส่งต่อไปยัง ${label} เรียบร้อยครับ (หากช่องข้อความว่าง ให้กด Ctrl+V)`;
      showFeedback(pasteHint, false);
    } else {
      showFeedback(`เปิด ${label} แล้ว กรุณาคัดลอกข้อความในกล่องดำไปวางในแชท`, true);
    }
  }

  function switchTab(tabName) {
    const tabs = [
      { name: 'showcase', btn: els.tabShowcase, panel: els.panelShowcase },
      { name: 'profile', btn: els.tabProfile, panel: els.panelProfile },
      { name: 'live', btn: els.tabLive, panel: els.panelLive }
    ];
    tabs.forEach((t) => {
      const active = t.name === tabName;
      t.btn.classList.toggle('active', active);
      t.btn.setAttribute('aria-selected', active ? 'true' : 'false');
      t.panel.classList.toggle('hidden', !active);
    });
    if (tabName === 'profile' && state.authState.isGoogle) {
      refreshMyHistory();
    }
  }

  function renderBarList(container, items) {
    if (!container) return;
    if (!items.length) {
      container.innerHTML = '<div class="helper-text">ยังไม่มีข้อมูล</div>';
      return;
    }
    const maxVal = Math.max(1, ...items.map((it) => it.value));
    container.innerHTML = items
      .map((it) => {
        const pct = Math.round((it.value / maxVal) * 100);
        return [
          '<div class="stats-bar-row">',
          `<div class="stats-bar-head"><span>${escapeHtml(it.label)}</span><strong>${it.value.toLocaleString('th-TH')}</strong></div>`,
          `<div class="stats-bar-track"><div class="stats-bar-fill" style="width:${pct}%"></div></div>`,
          '</div>'
        ].join('');
      })
      .join('');
  }

  function renderStatsSummary(data) {
    const d = data || {};
    els.statTotalEvents.textContent = (d.totalEvents || 0).toLocaleString('th-TH');
    els.statTotalCopies.textContent = (d.totalCopies || 0).toLocaleString('th-TH');
    els.statTotalAi.textContent = (d.totalAiOpens || 0).toLocaleString('th-TH');
    els.statTotalLive.textContent = (d.totalLiveRuns || 0).toLocaleString('th-TH');

    renderBarList(els.statsExamBars, [
      { label: 'RT ป.1 (สพฐ.)', value: d.exam_rt_p1 || 0 },
      { label: 'NT ป.3 (สพฐ.)', value: d.exam_nt_p3 || 0 },
      { label: 'O-NET ป.6', value: d.exam_onet_p6 || 0 },
      { label: 'O-NET ม.3', value: d.exam_onet_m3 || 0 },
      { label: 'O-NET ม.6', value: d.exam_onet_m6 || 0 }
    ]);

    renderBarList(els.statsSubjectBars, [
      { label: 'ภาษาไทย', value: d.subj_thai || 0 },
      { label: 'ภาษาอังกฤษ', value: d.subj_eng || 0 },
      { label: 'คณิตศาสตร์', value: d.subj_math || 0 },
      { label: 'วิทยาศาสตร์', value: d.subj_science || 0 },
      { label: 'สังคมศึกษาฯ', value: d.subj_soc || 0 },
      { label: 'อ่านออกเสียง (RT)', value: d.subj_rt_oral || 0 },
      { label: 'อ่านรู้เรื่อง (RT)', value: d.subj_rt_comp || 0 }
    ]);

    renderBarList(els.statsModeBars, [
      { label: '🎯 ถอดรหัสคะแนน', value: d.mode_decoder || 0 },
      { label: '💬 คำถามนำคิด 4 ขั้น', value: d.mode_scaffolding || 0 },
      { label: '🔄 โจทย์คู่ขนาน', value: d.mode_parallel || 0 },
      { label: '🛠️ แผนซ่อมเสริม', value: d.mode_remedial || 0 }
    ]);
  }

  // ==================== GLOBAL ANNOUNCEMENT & FEEDBACK ====================
  function renderAppConfig(cfg) {
    state.appConfig = cfg;
    const enabled = Boolean(cfg && cfg.announcementEnabled && String(cfg.announcementText || '').trim());
    if (enabled) {
      const type = ['info', 'warning', 'success'].includes(cfg.announcementType) ? cfg.announcementType : 'info';
      els.globalAnnouncementBanner.className = `announcement-banner announcement-${type}`;
      els.globalAnnouncementText.textContent = cfg.announcementText;
    } else {
      els.globalAnnouncementBanner.classList.add('hidden');
    }

    if (els.cfgAnnouncementEnabled) {
      els.cfgAnnouncementEnabled.checked = Boolean(cfg && cfg.announcementEnabled);
      els.cfgAnnouncementType.value = (cfg && cfg.announcementType) || 'info';
      els.cfgAnnouncementText.value = (cfg && cfg.announcementText) || '';
    }
  }

  function renderFeedbackStats(data) {
    state.feedbackStats = data;
    const d = data || {};
    const total = Number(d.totalReviews) || 0;
    const sum = Number(d.ratingSum) || 0;
    const avg = total > 0 ? (sum / total).toFixed(1) : '-';

    els.publicRatingAvg.textContent = avg;
    els.publicRatingCount.textContent = total.toLocaleString('th-TH');
    if (els.adminKpiRating) {
      els.adminKpiRating.textContent = total > 0 ? `${avg} ★` : '-';
    }

    els.publicMoodPills.innerHTML = [
      { key: 'love', val: d.mood_love || 0 },
      { key: 'easy', val: d.mood_easy || 0 },
      { key: 'idea', val: d.mood_idea || 0 },
      { key: 'confused', val: d.mood_confused || 0 },
      { key: 'feature', val: d.mood_feature || 0 }
    ]
      .map((m) => `<span class="mood-stat-pill">${escapeHtml(MOOD_LABELS[m.key])} <strong>${m.val}</strong></span>`)
      .join('');

    if (els.adminOvRatings) {
      renderBarList(els.adminOvRatings, [
        { label: '⭐⭐⭐⭐⭐ (5 ดาว)', value: d.star_5 || 0 },
        { label: '⭐⭐⭐⭐ (4 ดาว)', value: d.star_4 || 0 },
        { label: '⭐⭐⭐ (3 ดาว)', value: d.star_3 || 0 },
        { label: '⭐⭐ (2 ดาว)', value: d.star_2 || 0 },
        { label: '⭐ (1 ดาว)', value: d.star_1 || 0 }
      ]);
    }
  }

  function renderFeedbackRatingUI() {
    els.starBtns.forEach((btn) => {
      const v = Number(btn.getAttribute('data-star'));
      btn.classList.toggle('active', v <= state.feedbackRating);
    });
    els.feedbackRatingLabel.textContent = STAR_LABELS[state.feedbackRating] || '';
    setActiveButtons(els.moodBtns, 'data-mood', state.feedbackMood);
  }

  async function refreshMyFeedback() {
    if (!FirebaseService || !state.authState.isGoogle) {
      els.myFeedbackWrap.classList.add('hidden');
      return;
    }
    try {
      const items = await FirebaseService.fetchMyFeedback();
      if (!items.length) {
        els.myFeedbackWrap.classList.add('hidden');
        return;
      }
      els.myFeedbackWrap.classList.remove('hidden');
      els.myFeedbackList.innerHTML = items
        .map((it) => {
          const stars = '★'.repeat(it.rating || 5);
          const moodText = MOOD_LABELS[it.mood] || it.mood;
          const replyHtml = it.adminReply
            ? `<div class="admin-reply-box"><strong>💬 ตอบกลับจากแอดมิน:</strong> ${escapeHtml(it.adminReply)}</div>`
            : '';
          return [
            '<div class="my-feedback-item">',
            `<div><strong style="color:#f59e0b">${stars}</strong> · ${escapeHtml(moodText)} <span class="admin-subtext">(${escapeHtml(formatTimestamp(it.createdAt))})</span></div>`,
            it.comment ? `<div style="margin-top:4px">${escapeHtml(it.comment)}</div>` : '',
            replyHtml,
            '</div>'
          ].join('');
        })
        .join('');
    } catch (_) {
      els.myFeedbackWrap.classList.add('hidden');
    }
  }

  async function handleSubmitFeedback(e) {
    e.preventDefault();
    if (!isUnlocked()) {
      els.feedbackStatus.textContent = 'กรุณาเข้าสู่ระบบด้วย Gmail ก่อนส่งคะแนนและคำแนะนำครับ';
      els.feedbackStatus.style.color = '#b91c1c';
      return;
    }

    els.btnSubmitFeedback.disabled = true;
    els.feedbackStatus.textContent = 'กำลังบันทึกคะแนนและคำแนะนำ...';
    els.feedbackStatus.style.color = '#334155';

    try {
      await FirebaseService.submitFeedback({
        rating: state.feedbackRating,
        mood: state.feedbackMood,
        comment: els.feedbackComment.value,
        appVersion: APP_VERSION || 'v3.0.0'
      });
      els.feedbackComment.value = '';
      els.feedbackStatus.textContent = 'ขอบคุณสำหรับคะแนนและคำแนะนำครับ บันทึกเรียบร้อยแล้ว ✓';
      els.feedbackStatus.style.color = '#15803d';
      refreshMyFeedback();
    } catch (err) {
      els.feedbackStatus.textContent = `ส่งไม่สำเร็จ: ${err.message}`;
      els.feedbackStatus.style.color = '#b91c1c';
    } finally {
      els.btnSubmitFeedback.disabled = false;
    }
  }

  // ==================== PROFILE & HISTORY ====================
  async function refreshMyHistory() {
    if (!FirebaseService || !state.authState.isGoogle) return;
    try {
      const logs = await FirebaseService.fetchMyRecentLogs();
      if (!logs.length) {
        els.myHistoryContent.innerHTML =
          '<p class="showcase-empty">ยังไม่มีประวัติการใช้งานในบัญชีนี้ ลองกดคัดลอกหรือเปิด AI ดูได้เลยครับ</p>';
        return;
      }
      const itemsHtml = logs
        .map((row) => {
          const examLabel = EXAMS[row.exam] ? EXAMS[row.exam].label : row.exam || '-';
          const subjLabel = SUBJECT_META[row.subject] ? SUBJECT_META[row.subject].shortLabel : row.subject || '-';
          const modeLabel = MODE_LABELS[row.mode] || row.mode;
          const actionLabel = ACTION_LABELS[row.action] || row.action;
          return `<li class="history-item"><span><strong>${escapeHtml(actionLabel)}</strong> · ${escapeHtml(examLabel)} ${escapeHtml(subjLabel)} (${escapeHtml(modeLabel)})</span><span>${escapeHtml(formatTimestamp(row.createdAt))}</span></li>`;
        })
        .join('');
      els.myHistoryContent.innerHTML = `<ul class="history-list">${itemsHtml}</ul>`;
    } catch (_) {
      els.myHistoryContent.innerHTML = '<p class="showcase-empty">โหลดประวัติส่วนตัวไม่สำเร็จ กรุณากดรีเฟรชอีกครั้ง</p>';
    }
  }

  function populateProfileForm(user, profile) {
    const p = profile || {};
    const displayName = p.fullName || p.displayName || (user && user.displayName) || 'คุณครู';
    const email = p.email || (user && user.email) || '';
    const photo = p.photoURL || (user && user.photoURL) || '';
    const role = state.authState.isAdmin ? 'admin' : p.role || 'teacher';
    const status = p.accountStatus || 'active';

    els.profileGoogleName.textContent = displayName;
    els.profileGoogleEmail.textContent = email;
    if (photo) {
      els.profileAvatar.src = photo;
      els.profileAvatar.classList.remove('hidden');
    } else {
      els.profileAvatar.classList.add('hidden');
    }
    els.profileRoleBadge.textContent = ROLE_LABELS[role] || ROLE_LABELS.teacher;
    els.profileRoleBadge.className = `role-pill${role === 'admin' ? ' role-pill-admin' : ''}`;
    els.profileStatusBadge.textContent = status === 'suspended' ? 'ระงับสิทธิ์ชั่วคราว' : 'ใช้งานปกติ';
    els.profileStatusBadge.className = status === 'suspended' ? 'status-pill-suspended' : 'status-pill-active';
    els.profileTotalUses.textContent = (p.totalUses || 0).toLocaleString('th-TH');

    els.profileFullname.value = p.fullName || (user && user.displayName) || '';
    els.profileSchool.value = p.school || '';
    els.profileAffiliation.value = p.affiliation || '';
    els.profileGrade.value = p.teachingGrade || '';
    els.profileSubject.value = p.teachingSubject || '';
    els.profileHours.value = typeof p.teachingHoursPerWeek === 'number' && p.teachingHoursPerWeek > 0 ? String(p.teachingHoursPerWeek) : '';
    els.profileOtherNote.value = p.otherNote || '';
  }

  function renderAuthUI(authInfo) {
    state.authState = authInfo;
    if (authInfo.message) {
      els.statsStatusBanner.textContent = authInfo.message;
    } else if (authInfo.status === 'ready') {
      els.statsStatusBanner.textContent = 'Real-time · Firebase Spark Free Tier';
    }

    const isGoogle = Boolean(authInfo.isGoogle && authInfo.user);
    const unlocked = Boolean(isGoogle && !authInfo.isSuspended);

    if (els.promptGateWrap && els.authGateOverlay) {
      els.promptGateWrap.classList.toggle('is-locked', !unlocked);
      els.authGateOverlay.classList.toggle('hidden', unlocked);
    }

    if (els.btnSubmitFeedback && els.btnFeedbackGmailLogin) {
      els.btnSubmitFeedback.classList.toggle('hidden', !unlocked);
      els.btnFeedbackGmailLogin.classList.toggle('hidden', unlocked);
    }

    if (els.authGateEnvNote) {
      const mirrorUrl = (FirebaseService && FirebaseService.SAME_ORIGIN_APP_URL) || 'https://pisa-coach-korat.web.app/';
      if (isGoogle && authInfo.isSuspended) {
        els.authGateEnvNote.innerHTML =
          '<strong>🚫 บัญชีของคุณถูกระงับการใช้งานชั่วคราว:</strong> กรุณาติดต่อผู้ดูแลระบบกลุ่มนิเทศ ติดตาม และประเมินผล (ศธจ.นครราชสีมา)';
        els.authGateEnvNote.classList.remove('hidden');
      } else if (!unlocked && authInfo.isInApp) {
        els.authGateEnvNote.innerHTML =
          '<strong>⚠️ พบว่าคุณเปิดผ่านแอป (เช่น LINE / Zoom):</strong> แอปเหล่านี้มักบล็อกการล็อกอิน Google กรุณากดจุด 3 จุด (<code>⋮</code> หรือ <code>...</code>) มุมขวาบน แล้วเลือก <strong>"เปิดใน Chrome / Safari"</strong> หรือคัดลอกลิงก์ไปเปิดใน Chrome โดยตรงครับ<br><a href="' +
          mirrorUrl +
          '" target="_blank" rel="noopener" style="display:inline-block;margin-top:6px;font-weight:700;color:#1d4ed8;">🌐 ลิงก์ตรงสำหรับมือถือ: pisa-coach-korat.web.app ↗</a>';
        els.authGateEnvNote.classList.remove('hidden');
      } else if (!unlocked && authInfo.isFile) {
        els.authGateEnvNote.innerHTML =
          '<strong>⚠️ คุณกำลังเปิดจากไฟล์ในเครื่อง (file://):</strong> กรุณาเปิดผ่านลิงก์ <a href="' +
          mirrorUrl +
          '" target="_blank" rel="noopener"><code>pisa-coach-korat.web.app</code></a> เพื่อให้เข้าสู่ระบบด้วย Gmail ได้';
        els.authGateEnvNote.classList.remove('hidden');
      } else {
        els.authGateEnvNote.classList.add('hidden');
      }
    }

    if (isGoogle) {
      const p = authInfo.profile || {};
      const displayName = p.fullName || authInfo.user.displayName || authInfo.user.email || 'คุณครู';
      const roleKey = authInfo.isAdmin ? 'admin' : p.role || 'teacher';

      els.authStatusPill.classList.add('hidden');
      els.btnGmailLogin.classList.add('hidden');
      els.userBadge.classList.remove('hidden');
      els.userNameLabel.textContent = displayName;
      els.userRoleTag.textContent = ROLE_LABELS[roleKey] || ROLE_LABELS.teacher;

      if (authInfo.user.photoURL) {
        els.userAvatar.src = authInfo.user.photoURL;
        els.userAvatar.classList.remove('hidden');
      } else {
        els.userAvatar.classList.add('hidden');
      }

      els.profileGuestBox.classList.add('hidden');
      els.profileMemberBox.classList.remove('hidden');
      populateProfileForm(authInfo.user, p);
      refreshMyHistory();
      refreshMyFeedback();

      const needsProfile = p && p.profileCompleted === false;
      els.profileNudgeBanner.classList.toggle('hidden', !needsProfile);

      if (authInfo.isAdmin) {
        els.btnOpenAdmin.classList.remove('hidden');
      } else {
        els.btnOpenAdmin.classList.add('hidden');
        closeAdminConsole();
      }
      renderAll();
    } else {
      els.authStatusPill.classList.remove('hidden');
      els.btnGmailLogin.classList.remove('hidden');
      els.userBadge.classList.add('hidden');
      els.btnOpenAdmin.classList.add('hidden');
      closeAdminConsole();
      els.profileNudgeBanner.classList.add('hidden');
      els.profileGuestBox.classList.remove('hidden');
      els.profileMemberBox.classList.add('hidden');
      els.myFeedbackWrap.classList.add('hidden');
      renderAll();
    }
  }

  async function handleGmailLoginClick(triggerBtn) {
    try {
      if (triggerBtn) triggerBtn.disabled = true;
      els.btnGmailLogin.disabled = true;
      if (els.btnGateGmailLogin) els.btnGateGmailLogin.disabled = true;
      if (els.btnProfileGmailLogin) els.btnProfileGmailLogin.disabled = true;
      if (els.btnFeedbackGmailLogin) els.btnFeedbackGmailLogin.disabled = true;

      const user = await FirebaseService.signInWithGmail();
      if (user) {
        showFeedback('เข้าสู่ระบบด้วย Gmail และปลดล็อก Prompt เรียบร้อยครับ!', false);
      }
    } catch (err) {
      if ((err.customCode === 'POPUP_BLOCKED_CROSS_ORIGIN' || err.customCode === 'IN_APP_BROWSER') && els.authGateEnvNote) {
        const mirrorUrl = (FirebaseService && FirebaseService.SAME_ORIGIN_APP_URL) || 'https://pisa-coach-korat.web.app/';
        els.authGateEnvNote.innerHTML =
          '<strong>⚠️ เบราว์เซอร์นี้บล็อกหน้าต่างล็อกอิน Gmail:</strong><br>' +
          '1) หากเปิดจาก LINE/Zoom ให้กด <code>⋮</code> / <code>...</code> มุมขวา แล้วเลือก <strong>เปิดใน Chrome / Safari</strong><br>' +
          '2) หรือกดลิงก์ตรงสำหรับมือถือที่ไม่ติดข้อจำกัดเบราว์เซอร์: <a href="' +
          mirrorUrl +
          '" style="font-weight:700;color:#1d4ed8;">🌐 เปิดผ่าน pisa-coach-korat.web.app ↗</a>';
        els.authGateEnvNote.classList.remove('hidden');
      }
      showFeedback(err.message || 'ไม่สามารถเข้าสู่ระบบด้วย Gmail ได้', true);
    } finally {
      els.btnGmailLogin.disabled = false;
      if (els.btnGateGmailLogin) els.btnGateGmailLogin.disabled = false;
      if (els.btnProfileGmailLogin) els.btnProfileGmailLogin.disabled = false;
      if (els.btnFeedbackGmailLogin) els.btnFeedbackGmailLogin.disabled = false;
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    if (!state.authState.isGoogle) return;

    els.btnSaveProfile.disabled = true;
    els.profileSaveStatus.textContent = 'กำลังบันทึกข้อมูล...';
    els.profileSaveStatus.style.color = '#334155';

    try {
      await FirebaseService.saveMyProfile({
        fullName: els.profileFullname.value,
        school: els.profileSchool.value,
        affiliation: els.profileAffiliation.value,
        teachingGrade: els.profileGrade.value,
        teachingSubject: els.profileSubject.value,
        teachingHoursPerWeek: els.profileHours.value || 0,
        otherNote: els.profileOtherNote.value
      });
      els.profileSaveStatus.textContent = 'บันทึกข้อมูลพื้นฐานเรียบร้อยครับ ✓';
      els.profileSaveStatus.style.color = '#15803d';
    } catch (err) {
      els.profileSaveStatus.textContent = `บันทึกไม่สำเร็จ: ${err.message}`;
      els.profileSaveStatus.style.color = '#b91c1c';
    } finally {
      els.btnSaveProfile.disabled = false;
    }
  }

  // ==================== FULL-SYSTEM ADMIN CONSOLE ====================
  function openAdminConsole() {
    if (!state.authState.isAdmin) return;
    els.teacherWorkspaceView.classList.add('hidden');
    els.adminSection.classList.remove('hidden');
    switchAdminView(state.adminActiveView || 'overview');
    refreshAdminDashboard();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeAdminConsole() {
    els.adminSection.classList.add('hidden');
    els.teacherWorkspaceView.classList.remove('hidden');
  }

  function switchAdminView(viewName) {
    state.adminActiveView = viewName;
    els.adminNavBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-admin-view') === viewName);
    });
    const map = {
      overview: els.adminViewOverview,
      members: els.adminViewMembers,
      feedback: els.adminViewFeedback,
      logs: els.adminViewLogs,
      settings: els.adminViewSettings
    };
    Object.entries(map).forEach(([k, el]) => {
      if (el) el.classList.toggle('hidden', k !== viewName);
    });
    els.adminViewTitle.textContent = ADMIN_VIEW_TITLES[viewName] || ADMIN_VIEW_TITLES.overview;
  }

  function countGroupTop(rows, keyFn, fallbackLabel) {
    const counts = {};
    rows.forEach((r) => {
      const label = String(keyFn(r) || '').trim() || fallbackLabel;
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([label, value]) => ({ label, value }));
  }

  function renderAdminOverview() {
    const members = state.adminMembers;
    const total = members.length;
    const completed = members.filter((m) => Boolean(m.profileCompleted)).length;
    const activeCount = members.filter((m) => (m.accountStatus || 'active') === 'active').length;
    const suspendedCount = total - activeCount;

    const hoursList = members.map((m) => Number(m.teachingHoursPerWeek)).filter((n) => Number.isFinite(n) && n > 0);
    const avgHours = hoursList.length ? (hoursList.reduce((a, b) => a + b, 0) / hoursList.length).toFixed(1) : '0';
    const sumUses = members.reduce((a, m) => a + (Number(m.totalUses) || 0), 0);

    els.adminKpiTotal.textContent = total.toLocaleString('th-TH');
    els.adminKpiCompleted.textContent = completed.toLocaleString('th-TH');
    els.adminKpiActive.textContent = `${activeCount} / ${suspendedCount}`;
    els.adminKpiAvgHours.textContent = avgHours;
    els.adminKpiUses.textContent = sumUses.toLocaleString('th-TH');
    els.adminMemberCount.textContent = total.toLocaleString('th-TH');

    const newFbCount = state.adminFeedbacks.filter((f) => (f.status || 'new') === 'new').length;
    els.adminFbNewBadge.textContent = newFbCount.toLocaleString('th-TH');

    renderBarList(els.adminOvAffiliations, countGroupTop(members, (m) => m.affiliation, 'ยังไม่ระบุสังกัด'));
    renderBarList(els.adminOvGrades, countGroupTop(members, (m) => m.teachingGrade, 'ยังไม่ระบุระดับชั้น'));

    // Admin roles directory in settings
    const admins = members.filter((m) => m.role === 'admin' || String(m.email || '').toLowerCase() === 'saenyakorn.sa@gmail.com');
    els.adminRolesList.innerHTML = admins.length
      ? admins.map((a) => `<div>🛡️ <strong>${escapeHtml(a.fullName || a.displayName || '-')}</strong> (${escapeHtml(a.email)})</div>`).join('')
      : '<div>🛡️ saenyakorn.sa@gmail.com (Root Admin)</div>';
  }

  function getFilteredMembers() {
    const q = (els.adminSearchInput.value || '').trim().toLowerCase();
    const gradeFilter = els.adminFilterGrade.value;
    const roleFilter = els.adminFilterRole.value;
    const statusFilter = els.adminFilterStatus.value;
    const sortBy = els.adminSortMembers.value || 'recent';

    const list = state.adminMembers.filter((m) => {
      if (q) {
        const hay = [m.fullName, m.displayName, m.email, m.school, m.affiliation, m.teachingSubject, m.otherNote]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (gradeFilter && !String(m.teachingGrade || '').includes(gradeFilter)) return false;
      if (roleFilter && (m.role || 'teacher') !== roleFilter) return false;
      if (statusFilter && (m.accountStatus || 'active') !== statusFilter) return false;
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'uses') return (Number(b.totalUses) || 0) - (Number(a.totalUses) || 0);
      if (sortBy === 'hours') return (Number(b.teachingHoursPerWeek) || 0) - (Number(a.teachingHoursPerWeek) || 0);
      if (sortBy === 'name') {
        return String(a.fullName || a.displayName || '').localeCompare(String(b.fullName || b.displayName || ''), 'th');
      }
      const ta = a.lastLoginAt && a.lastLoginAt.toMillis ? a.lastLoginAt.toMillis() : 0;
      const tb = b.lastLoginAt && b.lastLoginAt.toMillis ? b.lastLoginAt.toMillis() : 0;
      return tb - ta;
    });

    return list;
  }

  function renderAdminMembersTable() {
    const filtered = getFilteredMembers();
    const totalPages = Math.max(1, Math.ceil(filtered.length / MEMBERS_PAGE_SIZE));
    if (state.membersPage > totalPages) state.membersPage = totalPages;
    const start = (state.membersPage - 1) * MEMBERS_PAGE_SIZE;
    const pageRows = filtered.slice(start, start + MEMBERS_PAGE_SIZE);

    els.adminMembersPageInfo.textContent = `แสดง ${pageRows.length} จาก ${filtered.length} คน (หน้า ${state.membersPage} / ${totalPages})`;
    els.btnMembersPrev.disabled = state.membersPage <= 1;
    els.btnMembersNext.disabled = state.membersPage >= totalPages;

    if (!pageRows.length) {
      els.adminMembersTbody.innerHTML = '<tr><td colspan="8" class="table-empty">ไม่พบข้อมูลสมาชิกตามเงื่อนไขที่กรอง</td></tr>';
      return;
    }

    els.adminMembersTbody.innerHTML = pageRows
      .map((m) => {
        const name = m.fullName || m.displayName || 'ไม่ระบุชื่อ';
        const role = m.role || 'teacher';
        const status = m.accountStatus || 'active';
        const hours = Number(m.teachingHoursPerWeek) > 0 ? `${m.teachingHoursPerWeek} คาบ` : '-';
        const isSelf = state.authState.user && m.uid === state.authState.user.uid;
        const avatarHtml = m.photoURL
          ? `<img src="${escapeHtml(m.photoURL)}" class="admin-avatar-sm" alt="" />`
          : '<div class="admin-avatar-sm"></div>';

        return [
          '<tr>',
          `<td><div class="admin-member-cell">${avatarHtml}<div><strong>${escapeHtml(name)}</strong><div class="admin-subtext">${escapeHtml(m.email)}</div></div></div></td>`,
          `<td><div>${escapeHtml(m.school || '-')}</div><div class="admin-subtext">${escapeHtml(m.affiliation || '')}</div></td>`,
          `<td><div>${escapeHtml(m.teachingGrade || '-')}</div><div class="admin-subtext">${escapeHtml(m.teachingSubject || '')}</div></td>`,
          `<td>${escapeHtml(hours)}</td>`,
          `<td><strong>${(m.totalUses || 0).toLocaleString('th-TH')}</strong></td>`,
          `<td><span class="role-pill${role === 'admin' ? ' role-pill-admin' : ''}">${escapeHtml(ROLE_LABELS[role] || role)}</span><br><span class="${status === 'suspended' ? 'status-pill-suspended' : 'status-pill-active'}">${status === 'suspended' ? 'ระงับสิทธิ์' : 'ปกติ'}</span></td>`,
          `<td class="admin-subtext">${escapeHtml(formatTimestamp(m.lastLoginAt))}</td>`,
          `<td><div class="admin-row-actions"><button type="button" class="btn btn-outline-dark btn-table-sm" data-admin-edit="${escapeHtml(m.uid)}">✏️ จัดการ</button>${isSelf ? '' : `<button type="button" class="btn btn-danger btn-table-sm" data-admin-del="${escapeHtml(m.uid)}">ลบ</button>`}</div></td>`,
          '</tr>'
        ].join('');
      })
      .join('');

    els.adminMembersTbody.querySelectorAll('[data-admin-edit]').forEach((btn) => {
      btn.addEventListener('click', () => openAdminEditModal(btn.getAttribute('data-admin-edit')));
    });
    els.adminMembersTbody.querySelectorAll('[data-admin-del]').forEach((btn) => {
      btn.addEventListener('click', () => handleQuickDeleteMember(btn.getAttribute('data-admin-del')));
    });
  }

  function getFilteredFeedbacks() {
    const q = (els.adminFbSearch.value || '').trim().toLowerCase();
    const starFilter = els.adminFbFilterStar.value;
    const moodFilter = els.adminFbFilterMood.value;
    const statusFilter = els.adminFbFilterStatus.value;

    return state.adminFeedbacks.filter((f) => {
      if (q) {
        const hay = [f.userName, f.userEmail, f.school, f.comment, f.adminReply].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (starFilter && String(f.rating) !== starFilter) return false;
      if (moodFilter && f.mood !== moodFilter) return false;
      if (statusFilter && (f.status || 'new') !== statusFilter) return false;
      return true;
    });
  }

  function renderAdminFeedbackList() {
    const rows = getFilteredFeedbacks();
    if (!rows.length) {
      els.adminFeedbackList.innerHTML = '<div class="table-empty">ยังไม่มีข้อเสนอแนะหรือคะแนนรีวิวตามเงื่อนไขที่เลือก</div>';
      return;
    }

    els.adminFeedbackList.innerHTML = rows
      .map((f) => {
        const stars = '★'.repeat(f.rating || 5) + '☆'.repeat(Math.max(0, 5 - (f.rating || 5)));
        const moodText = MOOD_LABELS[f.mood] || f.mood;
        const curStatus = f.status || 'new';
        return [
          `<div class="admin-fb-card" data-fb-card="${escapeHtml(f.id)}">`,
          '<div class="admin-fb-head">',
          `<div><span class="admin-fb-stars">${stars} (${f.rating}/5)</span> <span class="role-pill">${escapeHtml(moodText)}</span> <strong>${escapeHtml(f.userName || '-')}</strong> <span class="admin-subtext">(${escapeHtml(f.userEmail)} · ${escapeHtml(f.school || 'ไม่ระบุโรงเรียน')})</span></div>`,
          `<span class="admin-subtext">${escapeHtml(formatTimestamp(f.createdAt))} · ${escapeHtml(f.appVersion || '')}</span>`,
          '</div>',
          `<div class="admin-fb-comment">${escapeHtml(f.comment || '(ไม่ได้พิมพ์ข้อความเพิ่มเติม)')}</div>`,
          '<div class="admin-fb-controls">',
          `<select class="select-input text-input-sm" data-fb-status="${escapeHtml(f.id)}">`,
          `<option value="new"${curStatus === 'new' ? ' selected' : ''}>ใหม่ (รอตรวจ)</option>`,
          `<option value="reviewed"${curStatus === 'reviewed' ? ' selected' : ''}>รับทราบแล้ว</option>`,
          `<option value="planned"${curStatus === 'planned' ? ' selected' : ''}>นำไปพัฒนาแล้ว</option>`,
          '</select>',
          `<input type="text" class="text-input text-input-sm" data-fb-reply="${escapeHtml(f.id)}" value="${escapeHtml(f.adminReply || '')}" placeholder="พิมพ์ข้อความตอบกลับให้คุณครูเห็น..." maxlength="500" />`,
          `<button type="button" class="btn btn-primary btn-table-sm" data-fb-save="${escapeHtml(f.id)}">💾 บันทึก</button>`,
          `<button type="button" class="btn btn-danger btn-table-sm" data-fb-del="${escapeHtml(f.id)}">ลบ</button>`,
          '</div>',
          '</div>'
        ].join('');
      })
      .join('');

    els.adminFeedbackList.querySelectorAll('[data-fb-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-fb-save');
        const statusEl = els.adminFeedbackList.querySelector(`[data-fb-status="${id}"]`);
        const replyEl = els.adminFeedbackList.querySelector(`[data-fb-reply="${id}"]`);
        btn.disabled = true;
        try {
          await FirebaseService.adminUpdateFeedback(id, {
            status: statusEl ? statusEl.value : 'reviewed',
            adminReply: replyEl ? replyEl.value : ''
          });
          await refreshAdminDashboard();
          showFeedback('บันทึกสถานะและคำตอบกลับเรียบร้อยครับ', false);
        } catch (err) {
          showFeedback(`บันทึกไม่สำเร็จ: ${err.message}`, true);
        } finally {
          btn.disabled = false;
        }
      });
    });

    els.adminFeedbackList.querySelectorAll('[data-fb-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-fb-del');
        if (!window.confirm('ยืนยันลบข้อเสนอแนะรายการนี้หรือไม่?')) return;
        try {
          await FirebaseService.adminDeleteFeedback(id);
          await refreshAdminDashboard();
          showFeedback('ลบข้อเสนอแนะเรียบร้อยครับ', false);
        } catch (err) {
          showFeedback(`ลบไม่สำเร็จ: ${err.message}`, true);
        }
      });
    });
  }

  function getFilteredLogs() {
    const q = (els.adminLogSearch.value || '').trim().toLowerCase();
    const examFilter = els.adminLogFilterExam.value;
    return state.adminLogs.filter((r) => {
      if (examFilter && r.exam !== examFilter) return false;
      if (q) {
        const hay = [r.userName, r.userEmail, r.exam, r.subject, r.mode, r.action].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderAdminLogsTable() {
    const filtered = getFilteredLogs();
    const totalPages = Math.max(1, Math.ceil(filtered.length / LOGS_PAGE_SIZE));
    if (state.logsPage > totalPages) state.logsPage = totalPages;
    const start = (state.logsPage - 1) * LOGS_PAGE_SIZE;
    const pageRows = filtered.slice(start, start + LOGS_PAGE_SIZE);

    els.adminLogsPageInfo.textContent = `แสดง ${pageRows.length} จาก ${filtered.length} รายการ (หน้า ${state.logsPage} / ${totalPages})`;
    els.btnLogsPrev.disabled = state.logsPage <= 1;
    els.btnLogsNext.disabled = state.logsPage >= totalPages;

    if (!pageRows.length) {
      els.adminLogsTbody.innerHTML = '<tr><td colspan="7" class="table-empty">ไม่พบประวัติการใช้งาน</td></tr>';
      return;
    }

    els.adminLogsTbody.innerHTML = pageRows
      .map((r) => {
        const examLabel = EXAMS[r.exam] ? EXAMS[r.exam].label : r.exam || '-';
        const subjLabel = SUBJECT_META[r.subject] ? SUBJECT_META[r.subject].shortLabel : r.subject || '-';
        const modeLabel = MODE_LABELS[r.mode] || r.mode || '-';
        const actionLabel = ACTION_LABELS[r.action] || r.action || '-';
        return [
          '<tr>',
          `<td class="admin-subtext">${escapeHtml(formatTimestamp(r.createdAt))}</td>`,
          `<td><strong>${escapeHtml(r.userName || '-')}</strong><div class="admin-subtext">${escapeHtml(r.userEmail || '')}</div></td>`,
          `<td>${escapeHtml(examLabel)}</td>`,
          `<td>${escapeHtml(subjLabel)}</td>`,
          `<td>${escapeHtml(modeLabel)}</td>`,
          `<td>${escapeHtml(actionLabel)}</td>`,
          `<td>${r.isDemo ? 'ตัวอย่างจำลอง' : 'โจทย์ครูเอง'}</td>`,
          '</tr>'
        ].join('');
      })
      .join('');
  }

  async function refreshAdminDashboard() {
    if (!state.authState.isAdmin) return;
    els.adminStatusBanner.textContent = 'กำลังดึงข้อมูลสมาชิก รีวิว และประวัติจาก Firestore...';
    try {
      const [users, logs, feedbacks] = await Promise.all([
        FirebaseService.adminFetchAllUsers(),
        FirebaseService.adminFetchAllLogs(),
        FirebaseService.adminFetchAllFeedback()
      ]);
      state.adminMembers = users;
      state.adminLogs = logs;
      state.adminFeedbacks = feedbacks;

      renderAdminOverview();
      renderAdminMembersTable();
      renderAdminFeedbackList();
      renderAdminLogsTable();
      els.adminStatusBanner.textContent = `อัปเดตล่าสุด: สมาชิก ${users.length} คน · รีวิว ${feedbacks.length} รายการ · ประวัติ ${logs.length} รายการ`;
    } catch (err) {
      els.adminStatusBanner.textContent = `โหลดข้อมูลหลังบ้านไม่สำเร็จ: ${err.message}`;
    }
  }

  async function handleSaveAppConfig(e) {
    e.preventDefault();
    if (!state.authState.isAdmin) return;
    els.btnSaveConfig.disabled = true;
    els.adminConfigStatus.textContent = 'กำลังบันทึกประกาศ...';
    try {
      await FirebaseService.adminSaveAppConfig({
        announcementEnabled: els.cfgAnnouncementEnabled.checked,
        announcementType: els.cfgAnnouncementType.value,
        announcementText: els.cfgAnnouncementText.value
      });
      els.adminConfigStatus.textContent = 'เผยแพร่ประกาศขึ้นหน้าเว็บเรียบร้อยครับ ✓';
      els.adminConfigStatus.style.color = '#15803d';
    } catch (err) {
      els.adminConfigStatus.textContent = `บันทึกไม่สำเร็จ: ${err.message}`;
      els.adminConfigStatus.style.color = '#b91c1c';
    } finally {
      els.btnSaveConfig.disabled = false;
    }
  }

  function openAdminEditModal(uid) {
    const member = state.adminMembers.find((m) => m.uid === uid);
    if (!member) return;
    const isSelf = state.authState.user && member.uid === state.authState.user.uid;
    els.editUid.value = member.uid;
    els.adminEditEmailLabel.textContent = `อีเมล: ${member.email || '-'} · ใช้งานสะสม ${member.totalUses || 0} ครั้ง`;
    els.editFullname.value = member.fullName || member.displayName || '';
    els.editSchool.value = member.school || '';
    els.editAffiliation.value = member.affiliation || '';
    els.editGrade.value = member.teachingGrade || '';
    els.editSubject.value = member.teachingSubject || '';
    els.editHours.value = member.teachingHoursPerWeek || 0;
    els.editRole.value = member.role || 'teacher';
    els.editStatus.value = member.accountStatus || 'active';
    els.editOtherNote.value = member.otherNote || '';
    els.editAdminNote.value = member.adminNote || '';
    els.adminModalStatus.textContent = '';

    els.btnAdminDeleteMember.classList.toggle('hidden', isSelf);
    els.editRole.disabled = isSelf;
    els.editStatus.disabled = isSelf;
    els.adminEditModal.classList.remove('hidden');
  }

  function closeAdminEditModal() {
    els.adminEditModal.classList.add('hidden');
  }

  async function handleAdminSaveMember(e) {
    e.preventDefault();
    const uid = els.editUid.value;
    const existing = state.adminMembers.find((m) => m.uid === uid);
    if (!uid || !existing) return;

    els.btnAdminSaveMember.disabled = true;
    els.adminModalStatus.textContent = 'กำลังบันทึกข้อมูลสมาชิก...';

    try {
      await FirebaseService.adminUpdateMember(uid, {
        email: existing.email || '',
        fullName: els.editFullname.value,
        school: els.editSchool.value,
        affiliation: els.editAffiliation.value,
        teachingGrade: els.editGrade.value,
        teachingSubject: els.editSubject.value,
        teachingHoursPerWeek: els.editHours.value || 0,
        role: els.editRole.value,
        accountStatus: els.editStatus.value,
        otherNote: els.editOtherNote.value,
        adminNote: els.editAdminNote.value
      });
      closeAdminEditModal();
      await refreshAdminDashboard();
      showFeedback('อัปเดตข้อมูลสมาชิกเรียบร้อยครับ', false);
    } catch (err) {
      els.adminModalStatus.textContent = `บันทึกไม่สำเร็จ: ${err.message}`;
    } finally {
      els.btnAdminSaveMember.disabled = false;
    }
  }

  async function handleQuickDeleteMember(uid) {
    const member = state.adminMembers.find((m) => m.uid === uid);
    if (!member) return;
    if (!window.confirm(`ยืนยันลบข้อมูลสมาชิก "${member.fullName || member.email}" ออกจากระบบหรือไม่?`)) return;
    try {
      await FirebaseService.adminDeleteMember(uid);
      closeAdminEditModal();
      await refreshAdminDashboard();
      showFeedback(`ลบข้อมูลสมาชิก ${member.email} เรียบร้อยครับ`, false);
    } catch (err) {
      showFeedback(`ลบสมาชิกไม่สำเร็จ: ${err.message}`, true);
    }
  }

  function downloadCsv(filename, headers, rows) {
    const csvEscape = (val) => `"${String(val == null ? '' : val).replace(/"/g, '""')}"`;
    const lines = [headers.map(csvEscape).join(',')];
    rows.forEach((row) => lines.push(row.map(csvEscape).join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function exportMembersCsv() {
    const rows = getFilteredMembers();
    const headers = [
      'ชื่อ-นามสกุล', 'อีเมล', 'โรงเรียน/หน่วยงาน', 'สังกัด/เขตพื้นที่',
      'ระดับชั้นที่สอน', 'วิชาที่สอน', 'คาบสอน/สัปดาห์', 'ข้อมูลเพิ่มเติม',
      'บทบาท', 'สถานะบัญชี', 'จำนวนครั้งที่ใช้', 'เข้าใช้ล่าสุด'
    ];
    const data = rows.map((m) => [
      m.fullName || m.displayName || '', m.email || '', m.school || '', m.affiliation || '',
      m.teachingGrade || '', m.teachingSubject || '', m.teachingHoursPerWeek || 0, m.otherNote || '',
      ROLE_LABELS[m.role || 'teacher'] || m.role, m.accountStatus || 'active', m.totalUses || 0,
      formatTimestamp(m.lastLoginAt)
    ]);
    downloadCsv(`pisa-coach-members-${new Date().toISOString().slice(0, 10)}.csv`, headers, data);
  }

  function exportFeedbackCsv() {
    const rows = getFilteredFeedbacks();
    const headers = ['วัน-เวลา', 'ชื่อ', 'อีเมล', 'โรงเรียน', 'คะแนนดาว', 'อารมณ์', 'คำแนะนำ', 'สถานะ', 'คำตอบแอดมิน', 'เวอร์ชัน'];
    const data = rows.map((f) => [
      formatTimestamp(f.createdAt), f.userName || '', f.userEmail || '', f.school || '',
      f.rating || 0, MOOD_LABELS[f.mood] || f.mood, f.comment || '',
      FB_STATUS_LABELS[f.status || 'new'] || f.status, f.adminReply || '', f.appVersion || ''
    ]);
    downloadCsv(`pisa-coach-feedback-${new Date().toISOString().slice(0, 10)}.csv`, headers, data);
  }

  function exportLogsCsv() {
    const rows = getFilteredLogs();
    const headers = ['วัน-เวลา', 'ชื่อ', 'อีเมล', 'ระดับสอบ', 'วิชา', 'โหมด', 'การทำงาน', 'แหล่งโจทย์'];
    const data = rows.map((r) => [
      formatTimestamp(r.createdAt), r.userName || '', r.userEmail || '',
      EXAMS[r.exam] ? EXAMS[r.exam].label : r.exam,
      SUBJECT_META[r.subject] ? SUBJECT_META[r.subject].shortLabel : r.subject,
      MODE_LABELS[r.mode] || r.mode, ACTION_LABELS[r.action] || r.action,
      r.isDemo ? 'ตัวอย่างจำลอง' : 'โจทย์ครูเอง'
    ]);
    downloadCsv(`pisa-coach-logs-${new Date().toISOString().slice(0, 10)}.csv`, headers, data);
  }

  // ==================== MULTI-TURN LIVE GEMINI COACH ====================
  function renderLiveChatThread() {
    if (!state.liveChatHistory.length) {
      els.liveChatThread.innerHTML = '';
      els.liveChatThread.classList.add('hidden');
      els.liveFollowupBar.classList.add('hidden');
      els.btnLiveReset.classList.add('hidden');
      return;
    }
    els.liveChatThread.innerHTML = state.liveChatHistory
      .map((turn, idx) => {
        const isUser = turn.role === 'user';
        const rawText = (turn.parts && turn.parts[0] && turn.parts[0].text) || '';
        const label = isUser ? (idx === 0 ? '🧑‍🏫 Prompt หลัก (รอบที่ 1)' : '🧑‍🏫 คำถามต่อยอดจากครู') : '🤖 โค้ช AI';
        const bodyHtml = isUser && idx === 0
          ? `<p><em>ส่ง Prompt หลักวิเคราะห์โจทย์และเข็มทิศการสอนเรียบร้อย (${rawText.length.toLocaleString('th-TH')} ตัวอักษร)</em></p>`
          : renderSafeMarkdown(rawText);
        return `<div class="chat-msg ${isUser ? 'chat-msg-user' : 'chat-msg-model'}"><div class="chat-msg-role">${label}</div>${bodyHtml}</div>`;
      })
      .join('');
    els.liveChatThread.classList.remove('hidden');
    els.liveChatThread.scrollTop = els.liveChatThread.scrollHeight;
    els.btnLiveReset.classList.remove('hidden');
    if (state.liveChatHistory.some((t) => t.role === 'model')) {
      renderLiveFollowupChips();
      els.liveFollowupBar.classList.remove('hidden');
    }
  }

  function renderLiveFollowupChips() {
    if (!els.liveFollowupChips || !getFollowupPrompts) return;
    const items = getFollowupPrompts(state);
    els.liveFollowupChips.innerHTML = items
      .map((it) => `<button type="button" class="btn-chip-followup" data-live-chip="${escapeHtml(it.id)}">${escapeHtml(it.badge)}: ${escapeHtml(it.title)}</button>`)
      .join('');
    els.liveFollowupChips.querySelectorAll('[data-live-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = items.find((x) => x.id === btn.getAttribute('data-live-chip'));
        if (target) sendLiveChatTurn(target.prompt, false);
      });
    });
  }

  function resetLiveChat() {
    state.liveChatHistory = [];
    els.liveStatus.textContent = '';
    els.inputLiveFollowup.value = '';
    renderLiveChatThread();
  }

  async function sendLiveChatTurn(userMessage, isNewSession) {
    if (!requireGmailOrWarn()) {
      els.liveStatus.textContent = 'กรุณาเข้าสู่ระบบด้วย Gmail ก่อนใช้โหมดทดสอบรันสดครับ';
      return;
    }
    const apiKey = (els.inputApiKey.value || '').trim();
    const model = (els.inputModelName.value || 'gemini-2.5-flash').trim();
    const textToSend = (userMessage || '').trim();
    if (!apiKey) {
      els.liveStatus.textContent = 'กรุณาวาง Gemini API Key ชั่วคราวก่อนกดทดสอบครับ';
      return;
    }
    if (!textToSend) return;

    sessionStorage.setItem('pisa_coach_gemini_key', apiKey);
    const nextHistory = isNewSession ? [] : [...state.liveChatHistory];
    nextHistory.push({ role: 'user', parts: [{ text: textToSend }] });

    els.btnRunLive.disabled = true;
    els.btnLiveSendFollowup.disabled = true;
    els.liveStatus.textContent = `กำลังสนทนากับโมเดล ${model}...`;

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: nextHistory })
      });
      const data = await response.json();
      if (!response.ok) throw new Error((data && data.error && data.error.message) || `HTTP ${response.status}`);
      const candidate = data && data.candidates && data.candidates[0];
      const parts = candidate && candidate.content && candidate.content.parts;
      const replyText = Array.isArray(parts) ? parts.map((p) => p.text || '').join('\n') : '';
      if (!replyText.trim()) throw new Error('ไม่ได้รับข้อความตอบกลับจากโมเดล');

      nextHistory.push({ role: 'model', parts: [{ text: replyText }] });
      state.liveChatHistory = nextHistory;
      els.inputLiveFollowup.value = '';
      trackAction('run_live_ai');
      els.liveStatus.textContent = `ตอบกลับแล้ว (${model} · รอบที่ ${Math.ceil(nextHistory.length / 2)})`;
      renderLiveChatThread();
    } catch (err) {
      els.liveStatus.textContent = `ไม่สามารถรันสดได้: ${err.message} (สามารถกดปุ่ม "เปิดใน Gemini" ด้านบนแทนได้ทันที)`;
    } finally {
      els.btnRunLive.disabled = false;
      els.btnLiveSendFollowup.disabled = false;
    }
  }

  function runLiveGemini() {
    sendLiveChatTurn(els.promptOutput.textContent, true);
  }

  function bindEvents() {
    els.btnGmailLogin.addEventListener('click', () => handleGmailLoginClick(els.btnGmailLogin));
    if (els.btnGateGmailLogin) els.btnGateGmailLogin.addEventListener('click', () => handleGmailLoginClick(els.btnGateGmailLogin));
    if (els.btnProfileGmailLogin) els.btnProfileGmailLogin.addEventListener('click', () => handleGmailLoginClick(els.btnProfileGmailLogin));
    if (els.btnFeedbackGmailLogin) els.btnFeedbackGmailLogin.addEventListener('click', () => handleGmailLoginClick(els.btnFeedbackGmailLogin));

    els.btnGmailLogout.addEventListener('click', async () => {
      await FirebaseService.signOutUser();
      showFeedback('ออกจากระบบ Gmail เรียบร้อยครับ (กรุณาเข้าสู่ระบบอีกครั้งเมื่อต้องการคัดลอก Prompt)', false);
    });

    els.btnOpenProfile.addEventListener('click', () => {
      closeAdminConsole();
      switchTab('profile');
      els.panelProfile.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    els.btnNudgeFillProfile.addEventListener('click', () => {
      closeAdminConsole();
      switchTab('profile');
      els.panelProfile.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (els.profileSchool) els.profileSchool.focus();
    });

    els.btnOpenAdmin.addEventListener('click', () => {
      if (els.adminSection.classList.contains('hidden')) {
        openAdminConsole();
      } else {
        closeAdminConsole();
      }
    });
    els.btnAdminClose.addEventListener('click', closeAdminConsole);
    els.btnAdminRefresh.addEventListener('click', refreshAdminDashboard);
    els.btnAdminExportUsers.addEventListener('click', exportMembersCsv);
    els.btnAdminExportFeedback.addEventListener('click', exportFeedbackCsv);
    els.btnAdminExportLogs.addEventListener('click', exportLogsCsv);

    els.adminNavBtns.forEach((btn) => {
      btn.addEventListener('click', () => switchAdminView(btn.getAttribute('data-admin-view')));
    });

    els.adminSearchInput.addEventListener('input', () => { state.membersPage = 1; renderAdminMembersTable(); });
    els.adminFilterGrade.addEventListener('change', () => { state.membersPage = 1; renderAdminMembersTable(); });
    els.adminFilterRole.addEventListener('change', () => { state.membersPage = 1; renderAdminMembersTable(); });
    els.adminFilterStatus.addEventListener('change', () => { state.membersPage = 1; renderAdminMembersTable(); });
    els.adminSortMembers.addEventListener('change', () => { state.membersPage = 1; renderAdminMembersTable(); });
    els.btnMembersPrev.addEventListener('click', () => { if (state.membersPage > 1) { state.membersPage--; renderAdminMembersTable(); } });
    els.btnMembersNext.addEventListener('click', () => { state.membersPage++; renderAdminMembersTable(); });

    els.adminFbSearch.addEventListener('input', renderAdminFeedbackList);
    els.adminFbFilterStar.addEventListener('change', renderAdminFeedbackList);
    els.adminFbFilterMood.addEventListener('change', renderAdminFeedbackList);
    els.adminFbFilterStatus.addEventListener('change', renderAdminFeedbackList);

    els.adminLogSearch.addEventListener('input', () => { state.logsPage = 1; renderAdminLogsTable(); });
    els.adminLogFilterExam.addEventListener('change', () => { state.logsPage = 1; renderAdminLogsTable(); });
    els.btnLogsPrev.addEventListener('click', () => { if (state.logsPage > 1) { state.logsPage--; renderAdminLogsTable(); } });
    els.btnLogsNext.addEventListener('click', () => { state.logsPage++; renderAdminLogsTable(); });

    els.adminConfigForm.addEventListener('submit', handleSaveAppConfig);
    els.btnAdminCloseModal.addEventListener('click', closeAdminEditModal);
    els.btnAdminCancelModal.addEventListener('click', closeAdminEditModal);
    els.adminEditForm.addEventListener('submit', handleAdminSaveMember);
    els.btnAdminDeleteMember.addEventListener('click', () => handleQuickDeleteMember(els.editUid.value));

    // Teacher Feedback events
    els.starBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.feedbackRating = Number(btn.getAttribute('data-star')) || 5;
        renderFeedbackRatingUI();
      });
    });
    els.moodBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.feedbackMood = btn.getAttribute('data-mood') || 'love';
        renderFeedbackRatingUI();
      });
    });
    els.emojiChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const emoji = chip.getAttribute('data-emoji') || '';
        els.feedbackComment.value = `${els.feedbackComment.value}${els.feedbackComment.value ? ' ' : ''}${emoji}`;
        els.feedbackComment.focus();
      });
    });
    els.feedbackForm.addEventListener('submit', handleSubmitFeedback);

    els.profileForm.addEventListener('submit', handleSaveProfile);
    els.btnRefreshHistory.addEventListener('click', refreshMyHistory);

    els.btnPresenter.addEventListener('click', () => {
      const active = document.body.classList.toggle('presenter-mode');
      els.btnPresenter.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    els.btnHowto.addEventListener('click', () => els.howtoBanner.classList.toggle('hidden'));
    els.btnCloseHowto.addEventListener('click', () => els.howtoBanner.classList.add('hidden'));

    els.examBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextExam = btn.getAttribute('data-exam');
        if (!nextExam || !EXAMS[nextExam]) return;
        state.exam = nextExam;
        if (!EXAMS[nextExam].subjects.includes(state.subject)) {
          state.subject = EXAMS[nextExam].subjects[0];
        }
        state.isCustomPedagogy = false;
        renderSubjectsForExam();
        if (state.isDemoLoaded && !state.isCustomText) {
          loadMatchingDemo();
        } else {
          syncItemFormatSelector();
          syncBlueprintPicker(true);
          syncItemFormatSelector();
          syncPedagogySelector();
          renderAll();
        }
      });
    });

    els.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.getAttribute('data-mode');
        syncPedagogySelector();
        renderAll();
      });
    });

    els.selectItemFormat.addEventListener('change', (e) => {
      state.itemFormat = e.target.value;
      syncPedagogySelector();
      renderAll();
    });

    els.selectPedagogy.addEventListener('change', (e) => {
      state.pedagogy = e.target.value;
      state.isCustomPedagogy = true;
      syncPedagogySelector();
      renderAll();
    });

    els.btnResetPedagogy.addEventListener('click', () => {
      state.isCustomPedagogy = false;
      syncPedagogySelector();
      renderAll();
    });

    els.selectBlueprintStrand.addEventListener('change', (e) => {
      const strandId = e.target.value;
      const bp = BLUEPRINTS[getBlueprintKey()];
      if (!bp || !strandId) return;
      const strand = bp.strands.find((s) => s.id === strandId);
      if (!strand) return;
      state.blueprint = strand.text;
      els.inputBlueprint.value = strand.text;
      if (strand.format) {
        state.itemFormat = strand.format;
        syncItemFormatSelector();
      }
      syncPedagogySelector();
      renderAll();
    });

    els.btnLoadDemo.addEventListener('click', loadMatchingDemo);
    els.btnClearInputs.addEventListener('click', () => {
      state.blueprint = '';
      state.question = '';
      state.hasImage = false;
      state.isDemoLoaded = false;
      state.isCustomText = false;
      els.inputBlueprint.value = '';
      els.inputQuestion.value = '';
      els.checkHasImage.checked = false;
      els.selectBlueprintStrand.value = '';
      els.demoNotice.classList.add('hidden');
      renderAll();
    });

    els.inputBlueprint.addEventListener('input', (e) => {
      state.blueprint = e.target.value;
      state.isCustomText = true;
      state.isDemoLoaded = false;
      els.selectBlueprintStrand.value = '';
      els.demoNotice.classList.add('hidden');
      renderAll();
    });

    els.inputQuestion.addEventListener('input', (e) => {
      state.question = e.target.value;
      state.isCustomText = true;
      state.isDemoLoaded = false;
      els.demoNotice.classList.add('hidden');
      renderAll();
    });

    els.checkHasImage.addEventListener('change', (e) => {
      state.hasImage = e.target.checked;
      renderAll();
    });

    els.btnCopyPrompt.addEventListener('click', async () => {
      if (!requireGmailOrWarn()) return;
      const ok = await copyPromptToClipboard();
      if (ok) trackAction('copy');
      showFeedback(
        ok
          ? 'คัดลอก Prompt แล้ว! นำไปวางใน Gemini, ChatGPT หรือ Claude ได้ทันทีครับ'
          : 'เบราว์เซอร์ไม่อนุญาตคัดลอกอัตโนมัติ กรุณากดคลิกในกล่องดำแล้วกด Ctrl+A, Ctrl+C',
        !ok
      );
    });

    els.btnOpenGemini.addEventListener('click', () => openInAiProvider('gemini'));
    els.btnOpenChatgpt.addEventListener('click', () => openInAiProvider('chatgpt'));
    els.btnOpenClaude.addEventListener('click', () => openInAiProvider('claude'));

    els.tabShowcase.addEventListener('click', () => switchTab('showcase'));
    els.tabProfile.addEventListener('click', () => switchTab('profile'));
    els.tabLive.addEventListener('click', () => switchTab('live'));
    els.btnRunLive.addEventListener('click', runLiveGemini);
    els.btnLiveReset.addEventListener('click', resetLiveChat);
    els.btnLiveSendFollowup.addEventListener('click', () => sendLiveChatTurn(els.inputLiveFollowup.value, false));
    els.inputLiveFollowup.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendLiveChatTurn(els.inputLiveFollowup.value, false);
      }
    });

    const savedKey = sessionStorage.getItem('pisa_coach_gemini_key');
    if (savedKey) els.inputApiKey.value = savedKey;
  }

  if (els.appVersionBadge && APP_VERSION) els.appVersionBadge.textContent = APP_VERSION;
  if (els.adminSysVersion && APP_VERSION) els.adminSysVersion.textContent = APP_VERSION;

  bindEvents();
  renderFeedbackRatingUI();
  loadMatchingDemo();
  renderStatsSummary(null);
  renderFeedbackStats(null);
  renderAuthUI(state.authState);

  if (FirebaseService) {
    FirebaseService.init({
      onAuthChange: renderAuthUI,
      onStatsChange: renderStatsSummary,
      onFeedbackStatsChange: renderFeedbackStats,
      onAppConfigChange: renderAppConfig
    });
  }
})();
