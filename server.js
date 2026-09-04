require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const { Client, LocalAuth } = require('whatsapp-web.js');

// Load Configuration
const CONFIG_PATH = path.join(__dirname, 'config.json');
let config = {
  awayMode: true,
  replyMode: 'template',
  templateMessage: "Hi! 👋 I am currently away and unable to reply on WhatsApp right now. If it's urgent, please give me a direct phone call. Otherwise, I will get back to you as soon as I'm available!",
  cooldownMinutes: 15,
  ignoreGroups: true,
  ignoreBroadcasts: true,
  replyOnlyContacts: false,
  aiPrompt: "You are an automated assistant replying on behalf of the user who is currently away/busy. Be polite, concise, and helpful. Clarify that the user is away and will read their message later. If they ask a specific question or have an urgent matter, acknowledge it and suggest calling if time-sensitive. Keep replies short and natural (1-3 sentences max). Do not make up false facts or commitment times.",
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  port: process.env.PORT || 3000,
  enableSelfCommands: true
};

if (fs.existsSync(CONFIG_PATH)) {
  try {
    const loaded = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    config = { ...config, ...loaded };
  } catch (err) {
    console.error('Error reading config.json, using defaults:', err.message);
  }
}

function saveConfig() {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save config:', err.message);
  }
}

// App & Server Setup
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// In-Memory State
let clientStatus = 'initializing'; // 'initializing', 'waiting_qr', 'authenticated', 'ready', 'disconnected', 'auth_failure'
let qrCodeDataUrl = null;
let userInfo = null;
const cooldownMap = new Map(); // contactId -> timestamp
const activityLogs = []; // list of activity log objects

function addLog(entry) {
  const logItem = {
    id: Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
    timestamp: new Date().toISOString(),
    ...entry
  };
  activityLogs.unshift(logItem);
  if (activityLogs.length > 200) activityLogs.pop();
  broadcast({ type: 'new_log', data: logItem });
}

function broadcast(payload) {
  const message = JSON.stringify(payload);
  wss.clients.forEach(client => {
    if (client.readyState === 1) { // OPEN
      client.send(message);
    }
  });
}

// Detect Chrome on Windows or system
function getChromeExecutablePath() {
  const candidatePaths = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    process.env.LOCALAPPDATA + '\\Google\\Chrome\\Application\\chrome.exe'
  ].filter(Boolean);

  for (const p of candidatePaths) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

// WhatsApp Client Setup
let client = null;

function initializeWhatsAppClient() {
  if (client) {
    try {
      client.destroy();
    } catch (e) {
      console.warn('Error destroying existing client:', e.message);
    }
  }

  clientStatus = 'initializing';
  qrCodeDataUrl = null;
  broadcast({ type: 'status_update', data: { status: clientStatus, qrCode: null } });

  const chromePath = getChromeExecutablePath();
  console.log('Using Chrome executable:', chromePath || 'Default Puppeteer Chromium');

  client = new Client({
    authStrategy: new LocalAuth({
      dataPath: path.join(__dirname, '.wwebjs_auth')
    }),
    puppeteer: {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu'
      ],
      ...(chromePath ? { executablePath: chromePath } : {})
    }
  });

  client.on('qr', async (qr) => {
    console.log('WhatsApp QR Code received. Generating QR preview...');
    clientStatus = 'waiting_qr';
    try {
      qrCodeDataUrl = await QRCode.toDataURL(qr, { width: 300, margin: 2 });
    } catch (err) {
      console.error('Failed to generate QR Code data URL:', err);
    }
    broadcast({ type: 'status_update', data: { status: clientStatus, qrCode: qrCodeDataUrl } });
  });

  client.on('authenticated', () => {
    console.log('WhatsApp Authenticated successfully.');
    clientStatus = 'authenticated';
    qrCodeDataUrl = null;
    broadcast({ type: 'status_update', data: { status: clientStatus, qrCode: null } });
  });

  client.on('auth_failure', (msg) => {
    console.error('WhatsApp Authentication Failure:', msg);
    clientStatus = 'auth_failure';
    broadcast({ type: 'status_update', data: { status: clientStatus, error: msg } });
  });

  client.on('ready', () => {
    console.log('WhatsApp Bot is ready and listening!');
    clientStatus = 'ready';
    userInfo = client.info ? {
      name: client.info.pushname || 'User',
      number: client.info.wid?.user || ''
    } : null;

    broadcast({
      type: 'status_update',
      data: {
        status: clientStatus,
        user: userInfo,
        awayMode: config.awayMode
      }
    });

    addLog({
      type: 'system',
      sender: 'System',
      senderName: 'Bot Engine',
      message: 'WhatsApp Client connected and ready.',
      reply: null,
      reason: 'Session ready'
    });
  });

  client.on('disconnected', (reason) => {
    console.warn('WhatsApp Client Disconnected:', reason);
    clientStatus = 'disconnected';
    userInfo = null;
    broadcast({ type: 'status_update', data: { status: clientStatus, reason } });

    addLog({
      type: 'system',
      sender: 'System',
      senderName: 'Bot Engine',
      message: `WhatsApp disconnected: ${reason}`,
      reply: null,
      reason: 'Disconnected'
    });
  });

  // Handle incoming messages
  client.on('message_create', async (msg) => {
    try {
      await handleMessage(msg);
    } catch (err) {
      console.error('Error handling message:', err);
    }
  });

  client.initialize().catch(err => {
    console.error('Failed to initialize WhatsApp client:', err);
    clientStatus = 'disconnected';
    broadcast({ type: 'status_update', data: { status: clientStatus, error: err.message } });
  });
}

// Generate AI Reply using Google Gemini API
async function generateAiReply(incomingMessage, contactName) {
  const apiKey = config.geminiApiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Gemini API key is not configured.');
  }

  const { GoogleGenerativeAI } = require('@google/generative-ai');
  const genAI = new GoogleGenerativeAI(apiKey);

  const systemInstruction = config.aiPrompt || 'You are an auto-reply assistant.';
  const model = genAI.getGenerativeModel({
    model: 'gemini-1.5-flash',
    systemInstruction: systemInstruction
  });

  const prompt = `Context: A WhatsApp message was received from ${contactName}.
Message content: "${incomingMessage}"

Respond directly as an auto-reply message to ${contactName}. Keep it polite, helpful, and concise (1-3 sentences).`;

  const result = await model.generateContent(prompt);
  const response = await result.response;
  const text = response.text();

  if (text) {
    return text.trim();
  }
  throw new Error('No content returned by Gemini.');
}

// Message Processing Pipeline
async function handleMessage(msg) {
  const senderId = msg.from;
  const isFromMe = msg.fromMe;
  const isGroup = senderId.endsWith('@g.us');
  const isBroadcast = senderId === 'status@broadcast' || msg.isStatus;
  const messageBody = (msg.body || '').trim();

  // 1. Self Commands (Control via your own chat or saved messages)
  if (config.enableSelfCommands && (isFromMe || msg.to === client?.info?.wid?._serialized)) {
    const cmd = messageBody.toLowerCase();
    if (cmd === '.away on') {
      config.awayMode = true;
      saveConfig();
      await msg.reply('🌙 *Away Mode Enabled*\nI will now automatically reply to incoming messages when you are unavailable.');
      broadcast({ type: 'status_update', data: { awayMode: true } });
      addLog({
        type: 'system',
        sender: 'Self Command',
        senderName: 'You',
        message: messageBody,
        reply: 'Away Mode turned ON',
        reason: 'Self command executed'
      });
      return;
    }
    if (cmd === '.away off') {
      config.awayMode = false;
      saveConfig();
      await msg.reply('☀️ *Away Mode Disabled*\nAuto-replies are paused.');
      broadcast({ type: 'status_update', data: { awayMode: false } });
      addLog({
        type: 'system',
        sender: 'Self Command',
        senderName: 'You',
        message: messageBody,
        reply: 'Away Mode turned OFF',
        reason: 'Self command executed'
      });
      return;
    }
    if (cmd === '.away status' || cmd === '.status') {
      const modeText = config.awayMode ? '🟢 Active (Auto-replying)' : '⚪ Inactive (Paused)';
      const typeText = config.replyMode === 'ai' ? '🤖 AI Assistant (Gemini)' : '📝 Static Template';
      await msg.reply(`🤖 *WhatsApp Auto-Reply Status*\n\nStatus: ${modeText}\nMode: ${typeText}\nCooldown: ${config.cooldownMinutes} minutes\nGroups Ignored: ${config.ignoreGroups ? 'Yes' : 'No'}`);
      return;
    }
  }

  // Ignore outgoing messages sent by the user
  if (isFromMe) return;

  // Ignore status updates & broadcasts
  if (isBroadcast || (config.ignoreBroadcasts && msg.broadcast)) return;

  const contactName = msg._data?.notifyName || senderId.split('@')[0];

  // 2. Check if Away Mode is active
  if (!config.awayMode) {
    return; // Silently pass when away mode is disabled
  }

  // 3. Check Groups filter
  if (isGroup && config.ignoreGroups) {
    addLog({
      type: 'skipped',
      sender: senderId,
      senderName: contactName,
      message: messageBody || '[Media/Non-text]',
      reply: null,
      reason: 'Group message ignored by rule'
    });
    return;
  }

  // 4. Check Cooldown (Rate Limiting per contact)
  const now = Date.now();
  const cooldownMs = (config.cooldownMinutes || 15) * 60 * 1000;
  const lastReplyTime = cooldownMap.get(senderId) || 0;

  if (now - lastReplyTime < cooldownMs) {
    const remainingMins = Math.ceil((cooldownMs - (now - lastReplyTime)) / 60000);
    addLog({
      type: 'skipped',
      sender: senderId,
      senderName: contactName,
      message: messageBody || '[Media/Non-text]',
      reply: null,
      reason: `Cooldown active (${remainingMins}m remaining)`
    });
    return;
  }

  // 5. Generate Reply Content
  let replyContent = '';
  let usedMode = config.replyMode;

  if (config.replyMode === 'ai') {
    try {
      replyContent = await generateAiReply(messageBody, contactName);
    } catch (aiErr) {
      console.warn('AI generation failed, falling back to template:', aiErr.message);
      usedMode = 'fallback_template';
      replyContent = config.templateMessage.replace(/\{name\}/gi, contactName);
    }
  } else {
    replyContent = config.templateMessage.replace(/\{name\}/gi, contactName);
  }

  if (!replyContent) {
    replyContent = "Hi! I am currently away from WhatsApp and will get back to you soon.";
  }

  // 6. Send Reply
  try {
    await msg.reply(replyContent);
    cooldownMap.set(senderId, now);

    addLog({
      type: 'replied',
      sender: senderId,
      senderName: contactName,
      message: messageBody || '[Media/Attachment]',
      reply: replyContent,
      reason: `Replied via ${usedMode}`
    });
  } catch (sendErr) {
    console.error('Failed to send auto-reply:', sendErr);
    addLog({
      type: 'error',
      sender: senderId,
      senderName: contactName,
      message: messageBody,
      reply: null,
      reason: `Send failed: ${sendErr.message}`
    });
  }
}

// REST API Endpoints
app.get('/api/status', (req, res) => {
  res.json({
    status: clientStatus,
    qrCode: qrCodeDataUrl,
    awayMode: config.awayMode,
    replyMode: config.replyMode,
    user: userInfo,
    logsCount: activityLogs.length,
    cooldownContactsCount: cooldownMap.size
  });
});

app.get('/api/config', (req, res) => {
  // Return config with masked API key for security
  const maskedConfig = {
    ...config,
    geminiApiKey: config.geminiApiKey ? '••••••••' + config.geminiApiKey.slice(-4) : '',
    hasApiKey: Boolean(config.geminiApiKey || process.env.GEMINI_API_KEY)
  };
  res.json(maskedConfig);
});

app.post('/api/config', (req, res) => {
  const updates = req.body;

  // Don't overwrite API key if user left the masked placeholder
  if (updates.geminiApiKey && updates.geminiApiKey.startsWith('••••••••')) {
    delete updates.geminiApiKey;
  }

  config = { ...config, ...updates };
  saveConfig();

  broadcast({
    type: 'status_update',
    data: {
      awayMode: config.awayMode,
      replyMode: config.replyMode
    }
  });

  res.json({ success: true, message: 'Settings saved successfully!' });
});

app.post('/api/toggle-away', (req, res) => {
  config.awayMode = !config.awayMode;
  saveConfig();

  broadcast({
    type: 'status_update',
    data: { awayMode: config.awayMode }
  });

  addLog({
    type: 'system',
    sender: 'Dashboard',
    senderName: 'Web UI',
    message: `Away Mode toggled to: ${config.awayMode ? 'ON' : 'OFF'}`,
    reply: null,
    reason: 'Manual toggle from dashboard'
  });

  res.json({ success: true, awayMode: config.awayMode });
});

app.get('/api/logs', (req, res) => {
  res.json(activityLogs);
});

app.post('/api/clear-logs', (req, res) => {
  activityLogs.length = 0;
  broadcast({ type: 'logs_cleared' });
  res.json({ success: true });
});

app.post('/api/clear-cooldowns', (req, res) => {
  cooldownMap.clear();
  res.json({ success: true, message: 'All contact cooldowns cleared.' });
});

app.post('/api/restart-client', (req, res) => {
  console.log('Manual restart requested from dashboard.');
  initializeWhatsAppClient();
  res.json({ success: true, message: 'WhatsApp client restart initiated.' });
});

// Test Reply simulation endpoint
app.post('/api/test-reply', async (req, res) => {
  const { message = 'Hey, are you free for a quick meeting?', name = 'John' } = req.body;
  try {
    let reply = '';
    if (config.replyMode === 'ai') {
      reply = await generateAiReply(message, name);
    } else {
      reply = config.templateMessage.replace(/\{name\}/gi, name);
    }
    res.json({ success: true, simulatedReply: reply, mode: config.replyMode });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Start Server
const PORT = config.port || 3000;
server.listen(PORT, () => {
  console.log(`=========================================`);
  console.log(`🤖 WhatsApp Auto-Reply Bot Server running`);
  console.log(`🌐 Web Dashboard: http://localhost:${PORT}`);
  console.log(`=========================================`);

  // Start WhatsApp Client
  initializeWhatsAppClient();
});
