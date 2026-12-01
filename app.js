(function () {
  'use strict';

  const { GRADE_META, DOMAIN_META, buildPrompt, DEMO_ITEMS, FirebaseService } = window.PISACoach;

  const ACTION_LABELS = {
    copy: '📋 คัดลอก Prompt',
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
    grade: 'p6',
    domain: 'reading',
    mode: 'decoder',
    itemType: 'auto',
    blueprint: '',
    question: '',
    hasImage: false,
    isDemoLoaded: false,
    isCustomText: false,
    authState: { status: 'pending', message: '', user: null, isGoogle: false }
  };

  const els = {
    btnGmailLogin: document.getElementById('btn-gmail-login'),
    userBadge: document.getElementById('user-badge'),
    userAvatar: document.getElementById('user-avatar'),
    userNameLabel: document.getElementById('user-name-label'),
    btnGmailLogout: document.getElementById('btn-gmail-logout'),
    btnPresenter: document.getElementById('btn-presenter'),
    btnHowto: document.getElementById('btn-howto'),
    btnCloseHowto: document.getElementById('btn-close-howto'),
    howtoBanner: document.getElementById('howto-banner'),
    gradeBtns: document.querySelectorAll('[data-grade]'),
    domainBtns: document.querySelectorAll('[data-domain]'),
    modeBtns: document.querySelectorAll('[data-mode]'),
    selectItemType: document.getElementById('select-item-type'),
    btnLoadDemo: document.getElementById('btn-load-demo'),
    demoBadgeLabel: document.getElementById('demo-badge-label'),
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
    statGradeSplit: document.getElementById('stat-grade-split'),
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

  function getDemoKey() {
    return `${state.grade}-${state.domain}`;
  }

  function loadMatchingDemo() {
    const item = DEMO_ITEMS[getDemoKey()];
    if (!item) return;

    state.blueprint = item.blueprint;
    state.question = item.question;
    state.hasImage = Boolean(item.hasImage);
    state.isDemoLoaded = true;
    state.isCustomText = false;

    els.inputBlueprint.value = state.blueprint;
    els.inputQuestion.value = state.question;
    els.checkHasImage.checked = state.hasImage;
    els.demoNotice.classList.remove('hidden');

    renderAll();
  }

  function setActiveButtons(nodeList, attrName, activeValue) {
    nodeList.forEach((btn) => {
      const isMatch = btn.getAttribute(attrName) === activeValue;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-checked', isMatch ? 'true' : 'false');
    });
  }

  function renderShowcase() {
    const item = DEMO_ITEMS[getDemoKey()];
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
    setActiveButtons(els.gradeBtns, 'data-grade', state.grade);
    setActiveButtons(els.domainBtns, 'data-domain', state.domain);
    setActiveButtons(els.modeBtns, 'data-mode', state.mode);

    const gradeShort = GRADE_META[state.grade].shortLabel;
    const domainShort = DOMAIN_META[state.domain].shortLabel;
    els.demoBadgeLabel.textContent = `${gradeShort} · ${domainShort}`;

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
      grade: state.grade,
      domain: state.domain,
      mode: state.mode,
      itemType: state.itemType,
      isDemo: state.isDemoLoaded,
      hasImage: state.hasImage
    }).then(() => {
      if (state.authState.isGoogle) {
        refreshMyHistory();
      }
    });
  }

  async function copyPromptToClipboard() {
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
    const text = els.promptOutput.textContent;
    const copied = await copyPromptToClipboard();
    const encoded = encodeURIComponent(text);

    let url = 'https://gemini.google.com/app';
    let label = 'Gemini';
    let actionName = 'open_gemini';

    if (provider === 'chatgpt') {
      label = 'ChatGPT';
      actionName = 'open_chatgpt';
      url = encoded.length <= 3500 ? `https://chatgpt.com/?q=${encoded}` : 'https://chatgpt.com/';
    } else if (provider === 'claude') {
      label = 'Claude';
      actionName = 'open_claude';
      url = encoded.length <= 3500 ? `https://claude.ai/new?q=${encoded}` : 'https://claude.ai/new';
    }

    trackAction(actionName);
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
    els.statGradeSplit.textContent = `${(d.grade_p6 || 0).toLocaleString('th-TH')} / ${(d.grade_m3 || 0).toLocaleString('th-TH')}`;

    els.statsBreakdown.innerHTML = [
      `<strong>แยกตามด้าน PISA:</strong> การอ่าน <strong>${d.domain_reading || 0}</strong> · คณิตศาสตร์ <strong>${d.domain_math || 0}</strong> · วิทยาศาสตร์ <strong>${d.domain_science || 0}</strong>`,
      `<br><strong>แยกตามเป้าหมายการสอน:</strong> ถอดรหัสคะแนน <strong>${d.mode_decoder || 0}</strong> · คำถามนำคิด <strong>${d.mode_scaffolding || 0}</strong> · โจทย์คู่ขนาน <strong>${d.mode_parallel || 0}</strong> · ซ่อมเสริม <strong>${d.mode_remedial || 0}</strong>`
    ].join('');
  }

  async function refreshMyHistory() {
    if (!FirebaseService || !state.authState.isGoogle) return;
    try {
      const logs = await FirebaseService.fetchMyRecentLogs();
      if (!logs.length) {
        els.myHistoryContent.innerHTML = '<p class="showcase-empty">ยังไม่มีประวัติการใช้งานในบัญชีนี้ ลองกดคัดลอกหรือเปิด AI ดูได้เลยครับ</p>';
        return;
      }

      const itemsHtml = logs
        .map((row) => {
          const gradeLabel = GRADE_META[row.grade] ? GRADE_META[row.grade].shortLabel : row.grade;
          const domainLabel = DOMAIN_META[row.domain] ? DOMAIN_META[row.domain].shortLabel : row.domain;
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
          return `<li class="history-item"><span><strong>${escapeHtml(actionLabel)}</strong> · ${escapeHtml(gradeLabel)} ${escapeHtml(domainLabel)} (${escapeHtml(modeLabel)})</span><span>${escapeHtml(timeLabel)}</span></li>`;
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

    if (authInfo.isGoogle && authInfo.user) {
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
      els.btnGmailLogin.classList.remove('hidden');
      els.userBadge.classList.add('hidden');
      els.btnRefreshHistory.classList.add('hidden');
      els.myHistoryContent.innerHTML =
        'กด <strong>🔐 เข้าสู่ระบบด้วย Gmail</strong> ด้านบนขวา เพื่อบันทึกและดูประวัติการใช้งานส่วนตัวของคุณ (สถิติรวมด้านบนยังบันทึกให้ตามปกติโดยไม่ต้องล็อกอิน)';
    }
  }

  async function runLiveGemini() {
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

      trackAction('live_run');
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
    els.btnGmailLogin.addEventListener('click', async () => {
      try {
        els.btnGmailLogin.disabled = true;
        await FirebaseService.signInWithGmail();
        showFeedback('เข้าสู่ระบบด้วย Gmail เรียบร้อยครับ!', false);
      } catch (err) {
        showFeedback(err.message || 'ไม่สามารถเข้าสู่ระบบด้วย Gmail ได้', true);
      } finally {
        els.btnGmailLogin.disabled = false;
      }
    });

    els.btnGmailLogout.addEventListener('click', async () => {
      await FirebaseService.signOutUser();
      showFeedback('ออกจากระบบ Gmail เรียบร้อยครับ (ยังใช้งานต่อได้ตามปกติ)', false);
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

    els.gradeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.grade = btn.getAttribute('data-grade');
        if (state.isDemoLoaded && !state.isCustomText) {
          loadMatchingDemo();
        } else {
          renderAll();
        }
      });
    });

    els.domainBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.domain = btn.getAttribute('data-domain');
        if (state.isDemoLoaded && !state.isCustomText) {
          loadMatchingDemo();
        } else {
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

    els.selectItemType.addEventListener('change', (e) => {
      state.itemType = e.target.value;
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
      els.demoNotice.classList.add('hidden');
      renderAll();
    });

    els.inputBlueprint.addEventListener('input', (e) => {
      state.blueprint = e.target.value;
      state.isCustomText = true;
      state.isDemoLoaded = false;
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

  if (FirebaseService) {
    FirebaseService.init({
      onAuthChange: renderAuthUI,
      onStatsChange: renderStatsSummary
    });
  }
})();
