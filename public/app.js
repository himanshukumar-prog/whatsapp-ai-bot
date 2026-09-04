// WhatsApp AwayBot - Dashboard Client Application

document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements - Navigation & Status
  const connectionBadge = document.getElementById('connectionBadge');
  const connectionText = document.getElementById('connectionText');
  const awayModeSwitch = document.getElementById('awayModeSwitch');
  const awayModeStatusText = document.getElementById('awayModeStatusText');
  const toastMessage = document.getElementById('toastMessage');

  // DOM Elements - Metrics Cards
  const sessionUserLabel = document.getElementById('sessionUserLabel');
  const sessionDetailNote = document.getElementById('sessionDetailNote');
  const activeModeLabel = document.getElementById('activeModeLabel');
  const modeDetailNote = document.getElementById('modeDetailNote');
  const cooldownValueLabel = document.getElementById('cooldownValueLabel');
  const totalLogsCounter = document.getElementById('totalLogsCounter');

  // DOM Elements - QR & Auth
  const qrContainer = document.getElementById('qrContainer');
  const qrPlaceholder = document.getElementById('qrPlaceholder');
  const qrImage = document.getElementById('qrImage');
  const btnRestartClient = document.getElementById('btnRestartClient');
  const connectedContainer = document.getElementById('connectedContainer');
  const userAvatarLetter = document.getElementById('userAvatarLetter');
  const connectedUserName = document.getElementById('connectedUserName');
  const connectedUserPhone = document.getElementById('connectedUserPhone');
  const btnClearCooldowns = document.getElementById('btnClearCooldowns');
  const btnDisconnect = document.getElementById('btnDisconnect');

  // DOM Elements - Settings
  const btnSaveConfig = document.getElementById('btnSaveConfig');
  const modeTemplateRadio = document.getElementById('modeTemplate');
  const modeAiRadio = document.getElementById('modeAi');
  const templateSettingsView = document.getElementById('templateSettingsView');
  const aiSettingsView = document.getElementById('aiSettingsView');
  const templateMessageInput = document.getElementById('templateMessageInput');
  const geminiApiKeyInput = document.getElementById('geminiApiKeyInput');
  const btnToggleApiKeyEye = document.getElementById('btnToggleApiKeyEye');
  const aiPromptInput = document.getElementById('aiPromptInput');
  const cooldownInput = document.getElementById('cooldownInput');
  const checkIgnoreGroups = document.getElementById('checkIgnoreGroups');
  const checkIgnoreBroadcasts = document.getElementById('checkIgnoreBroadcasts');
  const checkSelfCommands = document.getElementById('checkSelfCommands');

  // DOM Elements - Simulator
  const simulatorForm = document.getElementById('simulatorForm');
  const simSenderName = document.getElementById('simSenderName');
  const simMessageInput = document.getElementById('simMessageInput');
  const btnRunSimulation = document.getElementById('btnRunSimulation');
  const simResultBox = document.getElementById('simResultBox');
  const simModeTag = document.getElementById('simModeTag');
  const simReplyBubble = document.getElementById('simReplyBubble');

  // DOM Elements - Activity Feed
  const logsContainer = document.getElementById('logsContainer');
  const emptyLogsPlaceholder = document.getElementById('emptyLogsPlaceholder');
  const logFilterSelect = document.getElementById('logFilterSelect');
  const btnClearLogs = document.getElementById('btnClearLogs');

  // In-memory state
  let cachedLogs = [];
  let ws = null;
  let toastTimer = null;

  // Show Toast Notification
  function showToast(text, type = 'success') {
    if (toastTimer) clearTimeout(toastTimer);
    toastMessage.textContent = text;
    toastMessage.className = `toast-notification ${type}`;
    toastMessage.classList.remove('hidden');

    toastTimer = setTimeout(() => {
      toastMessage.classList.add('hidden');
    }, 4000);
  }

  // Toggle Mode Radio View
  function updateModeViews() {
    const isAi = modeAiRadio.checked;
    if (isAi) {
      templateSettingsView.classList.add('hidden');
      aiSettingsView.classList.remove('hidden');
      activeModeLabel.textContent = 'Smart Gemini AI';
      modeDetailNote.textContent = 'Generates contextual intelligent replies';
    } else {
      templateSettingsView.classList.remove('hidden');
      aiSettingsView.classList.add('hidden');
      activeModeLabel.textContent = 'Custom Template';
      modeDetailNote.textContent = 'Polite instant pre-set message';
    }
  }

  modeTemplateRadio.addEventListener('change', updateModeViews);
  modeAiRadio.addEventListener('change', updateModeViews);

  // Toggle API Key Visibility
  btnToggleApiKeyEye.addEventListener('click', () => {
    if (geminiApiKeyInput.type === 'password') {
      geminiApiKeyInput.type = 'text';
      btnToggleApiKeyEye.textContent = '🔒';
    } else {
      geminiApiKeyInput.type = 'password';
      btnToggleApiKeyEye.textContent = '👁️';
    }
  });

  // Render Status
  function updateStatusUI(data) {
    const { status, qrCode, user, awayMode, replyMode } = data;

    // Away Mode Switch
    if (typeof awayMode === 'boolean') {
      awayModeSwitch.checked = awayMode;
      awayModeStatusText.textContent = awayMode ? 'ACTIVE' : 'PAUSED';
      const toggleCard = awayModeSwitch.closest('.away-toggle-card');
      if (toggleCard) {
        if (awayMode) toggleCard.classList.remove('paused');
        else toggleCard.classList.add('paused');
      }
    }

    // Response Mode
    if (replyMode) {
      if (replyMode === 'ai') {
        modeAiRadio.checked = true;
      } else {
        modeTemplateRadio.checked = true;
      }
      updateModeViews();
    }

    // Connection Status
    connectionBadge.className = 'status-pill';
    if (status === 'ready') {
      connectionBadge.classList.add('connected');
      connectionText.textContent = 'Connected & Listening';

      // Hide QR, show connected box
      qrContainer.classList.add('hidden');
      connectedContainer.classList.remove('hidden');

      if (user) {
        connectedUserName.textContent = user.name || 'WhatsApp Account';
        connectedUserPhone.textContent = user.number ? `+${user.number}` : 'Linked Device';
        userAvatarLetter.textContent = (user.name || 'W').charAt(0).toUpperCase();
        sessionUserLabel.textContent = user.name || 'Connected';
        sessionDetailNote.textContent = user.number ? `+${user.number}` : 'Active session';
      } else {
        sessionUserLabel.textContent = 'Connected';
        sessionDetailNote.textContent = 'Ready to handle away replies';
      }
    } else if (status === 'waiting_qr') {
      connectionBadge.classList.add('waiting');
      connectionText.textContent = 'Waiting for QR Scan';

      qrContainer.classList.remove('hidden');
      connectedContainer.classList.add('hidden');
      sessionUserLabel.textContent = 'Scan QR Code';
      sessionDetailNote.textContent = 'Open WhatsApp > Linked Devices';

      if (qrCode) {
        qrImage.src = qrCode;
        qrImage.classList.remove('hidden');
        qrPlaceholder.classList.add('hidden');
      }
    } else if (status === 'authenticated') {
      connectionBadge.classList.add('connected');
      connectionText.textContent = 'Authenticated...';
      sessionUserLabel.textContent = 'Logging In...';
      sessionDetailNote.textContent = 'Syncing WhatsApp chats';
      qrPlaceholder.innerHTML = '<div class="spinner"></div><span>Session authenticated. Syncing chats...</span>';
      qrPlaceholder.classList.remove('hidden');
      qrImage.classList.add('hidden');
    } else if (status === 'disconnected' || status === 'auth_failure') {
      connectionBadge.classList.add('disconnected');
      connectionText.textContent = status === 'auth_failure' ? 'Auth Failure' : 'Disconnected';
      qrContainer.classList.remove('hidden');
      connectedContainer.classList.add('hidden');
      sessionUserLabel.textContent = 'Disconnected';
      sessionDetailNote.textContent = 'Click Reload WhatsApp Client';
    } else {
      connectionBadge.classList.add('waiting');
      connectionText.textContent = 'Initializing Client...';
      sessionUserLabel.textContent = 'Initializing...';
      sessionDetailNote.textContent = 'Launching browser engine';
    }
  }

  // Load Status from Server
  async function fetchStatus() {
    try {
      const res = await fetch('/api/status');
      const data = await res.json();
      updateStatusUI(data);
      if (data.logsCount !== undefined) {
        totalLogsCounter.textContent = data.logsCount;
      }
    } catch (err) {
      console.error('Failed to fetch status:', err);
    }
  }

  // Load Configuration
  async function fetchConfig() {
    try {
      const res = await fetch('/api/config');
      const conf = await res.json();

      templateMessageInput.value = conf.templateMessage || '';
      aiPromptInput.value = conf.aiPrompt || '';
      cooldownInput.value = conf.cooldownMinutes || 15;
      cooldownValueLabel.textContent = `${conf.cooldownMinutes || 15} mins`;

      checkIgnoreGroups.checked = conf.ignoreGroups !== false;
      checkIgnoreBroadcasts.checked = conf.ignoreBroadcasts !== false;
      checkSelfCommands.checked = conf.enableSelfCommands !== false;

      if (conf.geminiApiKey) {
        geminiApiKeyInput.value = conf.geminiApiKey;
      }

      if (conf.replyMode === 'ai') {
        modeAiRadio.checked = true;
      } else {
        modeTemplateRadio.checked = true;
      }
      updateModeViews();

      awayModeSwitch.checked = conf.awayMode !== false;
      awayModeStatusText.textContent = conf.awayMode !== false ? 'ACTIVE' : 'PAUSED';
    } catch (err) {
      console.error('Failed to load config:', err);
    }
  }

  // Save Configuration
  btnSaveConfig.addEventListener('click', async () => {
    btnSaveConfig.disabled = true;
    btnSaveConfig.textContent = 'Saving...';

    const payload = {
      replyMode: modeAiRadio.checked ? 'ai' : 'template',
      templateMessage: templateMessageInput.value.trim(),
      aiPrompt: aiPromptInput.value.trim(),
      cooldownMinutes: parseInt(cooldownInput.value, 10) || 15,
      ignoreGroups: checkIgnoreGroups.checked,
      ignoreBroadcasts: checkIgnoreBroadcasts.checked,
      enableSelfCommands: checkSelfCommands.checked
    };

    const apiKeyVal = geminiApiKeyInput.value.trim();
    if (apiKeyVal && !apiKeyVal.startsWith('••••••••')) {
      payload.geminiApiKey = apiKeyVal;
    }

    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        showToast('Settings saved successfully!');
        cooldownValueLabel.textContent = `${payload.cooldownMinutes} mins`;
        updateModeViews();
      } else {
        showToast('Error saving settings', 'error');
      }
    } catch (err) {
      showToast('Connection error', 'error');
    } finally {
      btnSaveConfig.disabled = false;
      btnSaveConfig.innerHTML = `
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
          <polyline points="17 21 17 13 7 13 7 21"></polyline>
          <polyline points="7 3 7 8 15 8"></polyline>
        </svg>
        Save Settings
      `;
    }
  });

  // Toggle Away Mode
  awayModeSwitch.addEventListener('change', async () => {
    try {
      const res = await fetch('/api/toggle-away', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        awayModeStatusText.textContent = data.awayMode ? 'ACTIVE' : 'PAUSED';
        const toggleCard = awayModeSwitch.closest('.away-toggle-card');
        if (toggleCard) {
          if (data.awayMode) toggleCard.classList.remove('paused');
          else toggleCard.classList.add('paused');
        }
        showToast(`Away Mode is now ${data.awayMode ? 'ACTIVE' : 'PAUSED'}`);
      }
    } catch (err) {
      showToast('Failed to toggle Away Mode', 'error');
    }
  });

  // Simulator Form Submit
  simulatorForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = simSenderName.value.trim() || 'Sender';
    const message = simMessageInput.value.trim();

    if (!message) return;

    btnRunSimulation.disabled = true;
    btnRunSimulation.textContent = 'Generating...';

    try {
      const res = await fetch('/api/test-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, message })
      });
      const data = await res.json();

      if (data.success) {
        simModeTag.textContent = data.mode === 'ai' ? '🤖 Gemini AI' : '📝 Template';
        simReplyBubble.textContent = data.simulatedReply;
        simResultBox.classList.remove('hidden');
      } else {
        simModeTag.textContent = 'Error';
        simReplyBubble.textContent = `Simulation error: ${data.error}`;
        simResultBox.classList.remove('hidden');
      }
    } catch (err) {
      simModeTag.textContent = 'Network Error';
      simReplyBubble.textContent = `Could not reach server: ${err.message}`;
      simResultBox.classList.remove('hidden');
    } finally {
      btnRunSimulation.disabled = false;
      btnRunSimulation.innerHTML = `
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
          <polygon points="5 3 19 12 5 21 5 3"></polygon>
        </svg>
        Simulate Reply
      `;
    }
  });

  // Clear Cooldowns
  btnClearCooldowns.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/clear-cooldowns', { method: 'POST' });
      const data = await res.json();
      showToast(data.message || 'Cooldowns cleared!');
    } catch (err) {
      showToast('Error clearing cooldowns', 'error');
    }
  });

  // Restart WhatsApp Client
  async function restartClient() {
    if (!confirm('Restart the WhatsApp client connection?')) return;
    try {
      const res = await fetch('/api/restart-client', { method: 'POST' });
      const data = await res.json();
      showToast('Client restart triggered. Please wait...');
      updateStatusUI({ status: 'initializing' });
    } catch (err) {
      showToast('Error restarting client', 'error');
    }
  }

  btnRestartClient.addEventListener('click', restartClient);
  btnDisconnect.addEventListener('click', restartClient);

  // Activity Logs Rendering
  function formatTime(isoString) {
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch (e) {
      return '';
    }
  }

  function renderLogCard(item) {
    const card = document.createElement('div');
    card.className = `log-item ${item.type || 'system'}`;
    card.id = `log-${item.id}`;

    const senderDisplay = item.senderName || item.sender || 'Unknown';
    const numberClean = item.sender && item.sender.includes('@') ? item.sender.split('@')[0] : '';
    const reasonText = item.reason || item.type;

    let contentHtml = '';
    if (item.message) {
      contentHtml += `
        <div class="msg-incoming">
          <div class="msg-label">Incoming Message</div>
          <div>${escapeHtml(item.message)}</div>
        </div>
      `;
    }
    if (item.reply) {
      contentHtml += `
        <div class="msg-outgoing">
          <div class="msg-label">Bot Auto-Reply Sent</div>
          <div>${escapeHtml(item.reply)}</div>
        </div>
      `;
    }

    card.innerHTML = `
      <div class="log-meta">
        <div class="log-contact">
          <span class="log-contact-name">${escapeHtml(senderDisplay)}</span>
          ${numberClean ? `<span class="log-contact-number">+${escapeHtml(numberClean)}</span>` : ''}
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="log-reason-pill">${escapeHtml(reasonText)}</span>
          <span class="log-time">${formatTime(item.timestamp)}</span>
        </div>
      </div>
      ${contentHtml ? `<div class="log-messages">${contentHtml}</div>` : ''}
    `;

    return card;
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function filterAndRenderLogs() {
    const filter = logFilterSelect.value;
    logsContainer.innerHTML = '';

    const filtered = cachedLogs.filter(item => {
      if (filter === 'all') return true;
      if (filter === 'replied') return item.type === 'replied';
      if (filter === 'skipped') return item.type === 'skipped';
      if (filter === 'system') return item.type === 'system' || item.type === 'error';
      return true;
    });

    if (filtered.length === 0) {
      logsContainer.appendChild(emptyLogsPlaceholder);
      emptyLogsPlaceholder.classList.remove('hidden');
    } else {
      emptyLogsPlaceholder.classList.add('hidden');
      filtered.forEach(item => {
        logsContainer.appendChild(renderLogCard(item));
      });
    }

    totalLogsCounter.textContent = cachedLogs.length;
  }

  logFilterSelect.addEventListener('change', filterAndRenderLogs);

  async function fetchLogs() {
    try {
      const res = await fetch('/api/logs');
      cachedLogs = await res.json();
      filterAndRenderLogs();
    } catch (err) {
      console.error('Failed to fetch logs:', err);
    }
  }

  btnClearLogs.addEventListener('click', async () => {
    try {
      await fetch('/api/clear-logs', { method: 'POST' });
      cachedLogs = [];
      filterAndRenderLogs();
      showToast('Activity logs cleared');
    } catch (err) {
      showToast('Failed to clear logs', 'error');
    }
  });

  // WebSocket Live Updates
  function setupWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;

    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      console.log('Connected to WhatsApp AwayBot Live WebSocket.');
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'status_update') {
          updateStatusUI(msg.data);
        } else if (msg.type === 'new_log') {
          cachedLogs.unshift(msg.data);
          if (cachedLogs.length > 200) cachedLogs.pop();
          filterAndRenderLogs();
        } else if (msg.type === 'logs_cleared') {
          cachedLogs = [];
          filterAndRenderLogs();
        }
      } catch (err) {
        console.error('WS message error:', err);
      }
    };

    ws.onclose = () => {
      console.warn('WS disconnected. Reconnecting in 3s...');
      setTimeout(setupWebSocket, 3000);
    };

    ws.onerror = (err) => {
      console.error('WS error:', err);
      ws.close();
    };
  }

  // Initial Boot
  fetchStatus();
  fetchConfig();
  fetchLogs();
  setupWebSocket();
});
