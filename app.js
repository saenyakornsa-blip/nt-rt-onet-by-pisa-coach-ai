(function () {
  'use strict';

  const { EXAMS, SUBJECT_META, BLUEPRINTS, buildPrompt, DEMO_ITEMS, FirebaseService } = window.PISACoach;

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

  const state = {
    exam: 'onet_p6',
    subject: 'thai',
    mode: 'decoder',
    itemFormat: 'auto',
    blueprint: '',
    question: '',
    hasImage: false,
    isDemoLoaded: false,
    isCustomText: false,
    authState: {
      status: 'pending',
      message: '',
      user: null,
      isGoogle: false,
      isFile: window.location && window.location.protocol === 'file:',
      isInApp: /\b(Line|FBAN|FBAV|Instagram|MicroMessenger)\b/i.test((navigator && navigator.userAgent) || '')
    }
  };

  const els = {
    authStatusPill: document.getElementById('auth-status-pill'),
    btnGmailLogin: document.getElementById('btn-gmail-login'),
    userBadge: document.getElementById('user-badge'),
    userAvatar: document.getElementById('user-avatar'),
    userNameLabel: document.getElementById('user-name-label'),
    btnGmailLogout: document.getElementById('btn-gmail-logout'),
    promptGateWrap: document.getElementById('prompt-gate-wrap'),
    authGateOverlay: document.getElementById('auth-gate-overlay'),
    authGateEnvNote: document.getElementById('auth-gate-env-note'),
    btnGateGmailLogin: document.getElementById('btn-gate-gmail-login'),
    btnPresenter: document.getElementById('btn-presenter'),
    btnHowto: document.getElementById('btn-howto'),
    btnCloseHowto: document.getElementById('btn-close-howto'),
    howtoBanner: document.getElementById('howto-banner'),
    examBtns: document.querySelectorAll('[data-exam]'),
    examMetaNote: document.getElementById('exam-meta-note'),
    subjectGrid: document.getElementById('subject-grid'),
    modeBtns: document.querySelectorAll('[data-mode]'),
    selectItemFormat: document.getElementById('select-item-format'),
    btnLoadDemo: document.getElementById('btn-load-demo'),
    demoBadgeLabel: document.getElementById('demo-badge-label'),
    blueprintSummary: document.getElementById('blueprint-summary'),
    selectBlueprintStrand: document.getElementById('select-blueprint-strand'),
    demoNotice: document.getElementById('demo-notice'),
    inputBlueprint: document.getElementById('input-blueprint'),
    inputQuestion: document.getElementById('input-question'),
    btnClearInputs: document.getElementById('btn-clear-inputs'),
    checkHasImage: document.getElementById('check-has-image'),
    promptOutput: document.getElementById('prompt-output'),
    promptCharCount: document.getElementById('prompt-char-count'),
    btnCopyPrompt: document.getElementById('btn-copy-prompt'),
    btnOpenGemini: document.getElementById('btn-open-gemini'),
    btnOpenChatgpt: document.getElementById('btn-open-chatgpt'),
    btnOpenClaude: document.getElementById('btn-open-claude'),
    copyFeedback: document.getElementById('copy-feedback'),
    tabShowcase: document.getElementById('tab-showcase'),
    tabStats: document.getElementById('tab-stats'),
    tabLive: document.getElementById('tab-live'),
    panelShowcase: document.getElementById('panel-showcase'),
    panelStats: document.getElementById('panel-stats'),
    panelLive: document.getElementById('panel-live'),
    showcaseContent: document.getElementById('showcase-content'),
    statsStatusBanner: document.getElementById('stats-status-banner'),
    statTotalEvents: document.getElementById('stat-total-events'),
    statTotalCopies: document.getElementById('stat-total-copies'),
    statTotalAi: document.getElementById('stat-total-ai'),
    statTotalLive: document.getElementById('stat-total-live'),
    statsBreakdown: document.getElementById('stats-breakdown'),
    btnRefreshHistory: document.getElementById('btn-refresh-history'),
    myHistoryContent: document.getElementById('my-history-content'),
    inputApiKey: document.getElementById('input-api-key'),
    inputModelName: document.getElementById('input-model-name'),
    btnRunLive: document.getElementById('btn-run-live'),
    liveStatus: document.getElementById('live-status'),
    liveOutput: document.getElementById('live-output')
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
        if (state.isDemoLoaded && !state.isCustomText) {
          loadMatchingDemo();
        } else {
          syncBlueprintPicker(true);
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
        els.selectItemFormat.value = first.format;
      }
    } else {
      els.selectBlueprintStrand.value = '';
    }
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

    els.inputBlueprint.value = state.blueprint;
    els.inputQuestion.value = state.question;
    els.checkHasImage.checked = state.hasImage;
    els.selectItemFormat.value = state.itemFormat;
    els.demoNotice.classList.remove('hidden');

    syncBlueprintPicker(false);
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

    const promptText = buildPrompt(state);
    els.promptOutput.textContent = promptText;
    els.promptCharCount.textContent = `${promptText.length.toLocaleString('th-TH')} ตัวอักษร`;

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
        refreshMyHistory();
      }
    });
  }

  function isUnlocked() {
    return Boolean(state.authState && state.authState.isGoogle && state.authState.user);
  }

  function requireGmailOrWarn() {
    if (isUnlocked()) return true;
    showFeedback('กรุณาเข้าสู่ระบบด้วย Gmail ด้านบนขวาหรือปุ่มปลดล็อกก่อนคัดลอกและส่งต่อ Prompt ครับ', true);
    if (els.authGateOverlay) {
      els.authGateOverlay.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return false;
  }

  async function copyPromptToClipboard() {
    if (!isUnlocked()) return false;
    const text = els.promptOutput.textContent;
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
      { name: 'stats', btn: els.tabStats, panel: els.panelStats },
      { name: 'live', btn: els.tabLive, panel: els.panelLive }
    ];
    tabs.forEach((t) => {
      const active = t.name === tabName;
      t.btn.classList.toggle('active', active);
      t.btn.setAttribute('aria-selected', active ? 'true' : 'false');
      t.panel.classList.toggle('hidden', !active);
    });
    if (tabName === 'stats' && state.authState.isGoogle) {
      refreshMyHistory();
    }
  }

  function renderStatsSummary(data) {
    const d = data || {};
    els.statTotalEvents.textContent = (d.totalEvents || 0).toLocaleString('th-TH');
    els.statTotalCopies.textContent = (d.totalCopies || 0).toLocaleString('th-TH');
    els.statTotalAi.textContent = (d.totalAiOpens || 0).toLocaleString('th-TH');
    els.statTotalLive.textContent = (d.totalLiveRuns || 0).toLocaleString('th-TH');

    els.statsBreakdown.innerHTML = [
      `<strong>แยกตามระดับสอบ:</strong> RT ป.1 <strong>${d.exam_rt_p1 || 0}</strong> · NT ป.3 <strong>${d.exam_nt_p3 || 0}</strong> · O-NET ป.6 <strong>${d.exam_onet_p6 || 0}</strong> · O-NET ม.3 <strong>${d.exam_onet_m3 || 0}</strong> · O-NET ม.6 <strong>${d.exam_onet_m6 || 0}</strong>`,
      `<br><strong>แยกตามวิชา:</strong> ไทย <strong>${d.subj_thai || 0}</strong> · อังกฤษ <strong>${d.subj_eng || 0}</strong> · คณิต <strong>${d.subj_math || 0}</strong> · วิทย์ <strong>${d.subj_science || 0}</strong> · สังคมฯ <strong>${d.subj_soc || 0}</strong> · อ่านออกเสียง RT <strong>${d.subj_rt_oral || 0}</strong> · อ่านรู้เรื่อง RT <strong>${d.subj_rt_comp || 0}</strong>`,
      `<br><strong>แยกตามโหมดการสอน:</strong> ถอดรหัสคะแนน <strong>${d.mode_decoder || 0}</strong> · คำถามนำคิด <strong>${d.mode_scaffolding || 0}</strong> · โจทย์คู่ขนาน <strong>${d.mode_parallel || 0}</strong> · ซ่อมเสริม <strong>${d.mode_remedial || 0}</strong>`
    ].join('');
  }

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
          const timeLabel =
            row.createdAt && typeof row.createdAt.toDate === 'function'
              ? row.createdAt.toDate().toLocaleString('th-TH', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit'
                })
              : 'เมื่อสักครู่';
          return `<li class="history-item"><span><strong>${escapeHtml(actionLabel)}</strong> · ${escapeHtml(examLabel)} ${escapeHtml(subjLabel)} (${escapeHtml(modeLabel)})</span><span>${escapeHtml(timeLabel)}</span></li>`;
        })
        .join('');

      els.myHistoryContent.innerHTML = `<ul class="history-list">${itemsHtml}</ul>`;
    } catch (_) {
      els.myHistoryContent.innerHTML = '<p class="showcase-empty">โหลดประวัติส่วนตัวไม่สำเร็จ กรุณากดรีเฟรชอีกครั้ง</p>';
    }
  }

  function renderAuthUI(authInfo) {
    state.authState = authInfo;
    if (authInfo.message) {
      els.statsStatusBanner.textContent = authInfo.message;
    } else if (authInfo.status === 'ready') {
      els.statsStatusBanner.textContent = 'เชื่อมต่อฐานข้อมูลสถิติ Firebase (Spark Free Tier) แบบ Real-time แล้ว';
    }

    const unlocked = Boolean(authInfo.isGoogle && authInfo.user);

    // Action-Level Auth Gate on Step 3
    if (els.promptGateWrap && els.authGateOverlay) {
      els.promptGateWrap.classList.toggle('is-locked', !unlocked);
      els.authGateOverlay.classList.toggle('hidden', unlocked);
    }

    if (els.authGateEnvNote) {
      if (!unlocked && authInfo.isInApp) {
        els.authGateEnvNote.innerHTML =
          '<strong>⚠️ พบว่าคุณเปิดผ่านเบราว์เซอร์ในแอป (เช่น LINE):</strong> การล็อกอิน Gmail อาจถูกบล็อก กรุณากดจุด 3 จุด (⋮) หรือปุ่มแชร์มุมขวา แล้วเลือก <strong>"เปิดในเบราว์เซอร์เริ่มต้น (Chrome / Safari)"</strong> ก่อนกดเข้าสู่ระบบ';
        els.authGateEnvNote.classList.remove('hidden');
      } else if (!unlocked && authInfo.isFile) {
        els.authGateEnvNote.innerHTML =
          '<strong>⚠️ คุณกำลังเปิดจากไฟล์ในเครื่อง (file://):</strong> กรุณาเปิดผ่านลิงก์ <code>https://saenyakornsa-blip.github.io/nt-rt-onet-by-pisa-coach-ai/</code> เพื่อให้เข้าสู่ระบบด้วย Gmail ได้';
        els.authGateEnvNote.classList.remove('hidden');
      } else {
        els.authGateEnvNote.classList.add('hidden');
      }
    }

    if (unlocked) {
      if (els.authStatusPill) els.authStatusPill.classList.add('hidden');
      els.btnGmailLogin.classList.add('hidden');
      els.userBadge.classList.remove('hidden');
      els.userNameLabel.textContent = authInfo.user.displayName || authInfo.user.email || 'คุณครู';
      if (authInfo.user.photoURL) {
        els.userAvatar.src = authInfo.user.photoURL;
        els.userAvatar.classList.remove('hidden');
      } else {
        els.userAvatar.classList.add('hidden');
      }
      els.btnRefreshHistory.classList.remove('hidden');
      refreshMyHistory();
    } else {
      if (els.authStatusPill) els.authStatusPill.classList.remove('hidden');
      els.btnGmailLogin.classList.remove('hidden');
      els.userBadge.classList.add('hidden');
      els.btnRefreshHistory.classList.add('hidden');
      els.myHistoryContent.innerHTML =
        'กรุณากด <strong>🔐 เข้าสู่ระบบด้วย Gmail</strong> ด้านบนขวา เพื่อปลดล็อกการคัดลอก Prompt และบันทึกประวัติการใช้งานของคุณ';
    }
  }

  async function handleGmailLoginClick(triggerBtn) {
    try {
      if (triggerBtn) triggerBtn.disabled = true;
      els.btnGmailLogin.disabled = true;
      if (els.btnGateGmailLogin) els.btnGateGmailLogin.disabled = true;
      const user = await FirebaseService.signInWithGmail();
      if (user) {
        showFeedback('เข้าสู่ระบบด้วย Gmail และปลดล็อก Prompt เรียบร้อยครับ!', false);
      }
    } catch (err) {
      showFeedback(err.message || 'ไม่สามารถเข้าสู่ระบบด้วย Gmail ได้', true);
    } finally {
      els.btnGmailLogin.disabled = false;
      if (els.btnGateGmailLogin) els.btnGateGmailLogin.disabled = false;
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  async function runLiveGemini() {
    if (!requireGmailOrWarn()) {
      els.liveStatus.textContent = 'กรุณาเข้าสู่ระบบด้วย Gmail ก่อนใช้โหมดทดสอบรันสดครับ';
      return;
    }
    const apiKey = (els.inputApiKey.value || '').trim();
    const model = (els.inputModelName.value || 'gemini-2.5-flash').trim();
    const promptText = els.promptOutput.textContent;

    if (!apiKey) {
      els.liveStatus.textContent = 'กรุณาวาง Gemini API Key ชั่วคราวก่อนกดทดสอบครับ';
      return;
    }

    sessionStorage.setItem('pisa_coach_gemini_key', apiKey);
    els.btnRunLive.disabled = true;
    els.liveStatus.textContent = `กำลังส่งคำขอไปยังโมเดล ${model}...`;
    els.liveOutput.classList.add('hidden');

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }]
        })
      });

      const data = await response.json();
      if (!response.ok) {
        const msg = (data && data.error && data.error.message) || `HTTP ${response.status}`;
        throw new Error(msg);
      }

      const candidate = data && data.candidates && data.candidates[0];
      const parts = candidate && candidate.content && candidate.content.parts;
      const replyText = Array.isArray(parts) ? parts.map((p) => p.text || '').join('\n') : '';

      if (!replyText.trim()) {
        throw new Error('ไม่ได้รับข้อความตอบกลับจากโมเดล');
      }

      trackAction('run_live_ai');
      els.liveStatus.textContent = `วิเคราะห์เสร็จสิ้น (${model})`;
      els.liveOutput.innerHTML = renderSafeMarkdown(replyText);
      els.liveOutput.classList.remove('hidden');
    } catch (err) {
      els.liveStatus.textContent = `ไม่สามารถรันสดได้: ${err.message} (สามารถกดปุ่ม "เปิดใน Gemini" ด้านบนแทนได้ทันที)`;
    } finally {
      els.btnRunLive.disabled = false;
    }
  }

  function bindEvents() {
    els.btnGmailLogin.addEventListener('click', () => handleGmailLoginClick(els.btnGmailLogin));
    if (els.btnGateGmailLogin) {
      els.btnGateGmailLogin.addEventListener('click', () => handleGmailLoginClick(els.btnGateGmailLogin));
    }

    els.btnGmailLogout.addEventListener('click', async () => {
      await FirebaseService.signOutUser();
      showFeedback('ออกจากระบบ Gmail เรียบร้อยครับ (กรุณาเข้าสู่ระบบอีกครั้งเมื่อต้องการคัดลอก Prompt)', false);
    });

    els.btnRefreshHistory.addEventListener('click', refreshMyHistory);

    els.btnPresenter.addEventListener('click', () => {
      const active = document.body.classList.toggle('presenter-mode');
      els.btnPresenter.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    els.btnHowto.addEventListener('click', () => {
      els.howtoBanner.classList.toggle('hidden');
    });

    els.btnCloseHowto.addEventListener('click', () => {
      els.howtoBanner.classList.add('hidden');
    });

    els.examBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextExam = btn.getAttribute('data-exam');
        if (!nextExam || !EXAMS[nextExam]) return;
        state.exam = nextExam;
        if (!EXAMS[nextExam].subjects.includes(state.subject)) {
          state.subject = EXAMS[nextExam].subjects[0];
        }
        renderSubjectsForExam();
        if (state.isDemoLoaded && !state.isCustomText) {
          loadMatchingDemo();
        } else {
          syncBlueprintPicker(true);
          renderAll();
        }
      });
    });

    els.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.mode = btn.getAttribute('data-mode');
        renderAll();
      });
    });

    els.selectItemFormat.addEventListener('change', (e) => {
      state.itemFormat = e.target.value;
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
        els.selectItemFormat.value = strand.format;
      }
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
      if (ok) {
        trackAction('copy');
      }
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
    els.tabStats.addEventListener('click', () => switchTab('stats'));
    els.tabLive.addEventListener('click', () => switchTab('live'));
    els.btnRunLive.addEventListener('click', runLiveGemini);

    const savedKey = sessionStorage.getItem('pisa_coach_gemini_key');
    if (savedKey) {
      els.inputApiKey.value = savedKey;
    }
  }

  bindEvents();
  loadMatchingDemo();
  renderStatsSummary(null);
  renderAuthUI(state.authState);

  if (FirebaseService) {
    FirebaseService.init({
      onAuthChange: renderAuthUI,
      onStatsChange: renderStatsSummary
    });
  }
})();
