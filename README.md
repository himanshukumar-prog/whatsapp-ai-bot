# 🤖 WhatsApp AwayBot | Smart Auto-Reply & Absence Manager

A personal WhatsApp auto-responder with an interactive web dashboard, customizable away messages, Google Gemini AI responses, anti-spam cooldown protection, and persistent multi-device login.

---

## ✨ Features

- 📱 **Works with your Personal WhatsApp**: Connects directly via WhatsApp Web Multi-Device protocol.
- 💾 **One-Time QR Scan**: Uses `LocalAuth` session caching so you don't need to re-scan every time the app starts.
- 🌙 **Away Mode**: One-click master toggle switch on the web dashboard to start or pause auto-replies.
- 💬 **Mobile Self-Commands**: Text yourself `.away on`, `.away off`, or `.status` from your phone to toggle Away Mode without touching your laptop.
- 🤖 **Google Gemini AI Assistant**: Contextual, polite responses crafted by Gemini according to your custom persona/instructions.
- 📝 **Custom Template Mode**: Instant pre-set away messages with `{name}` dynamic contact name substitution.
- 🛡️ **Anti-Spam Cooldown**: Built-in rate limiting (e.g. 15 minutes) ensures you never spam contacts who send multiple rapid messages.
- 👥 **Group Chat Protection**: Ignores group conversations and status broadcasts by default so you never send awkward automated replies in public groups.
- 🧪 **Built-in Reply Simulator**: Test and preview how the bot answers sample messages right in the dashboard.
- 📊 **Real-Time Live Activity Feed**: WebSocket-powered stream of incoming messages and sent auto-replies.

---

## 🚀 Getting Started

### 1. Open Terminal and Navigate to Project
```powershell
cd C:\Users\HP\.gemini\antigravity-ide\scratch\whatsapp-ai-bot
```

### 2. Install Dependencies
```powershell
npm install
```

### 3. Start the Application
```powershell
npm start
```

### 4. Open the Web Dashboard
Navigate to:
```
http://localhost:3000
```

### 5. Link Your WhatsApp
1. Open WhatsApp on your phone.
2. Go to **Settings** (or the 3-dots menu) &rarr; **Linked Devices** &rarr; **Link a Device**.
3. Point your camera at the QR code displayed on the web dashboard.
4. Once scanned, your session will be authenticated and saved locally!

---

## ⚙️ Configuration Options

| Setting | Description | Default |
| :--- | :--- | :--- |
| **Away Mode** | Enable or disable auto-replies | `true` |
| **Response Mode** | Switch between `Custom Template` or `Smart Gemini AI` | `template` |
| **Template Message** | The message sent to senders (supports `{name}`) | Polite default |
| **Gemini API Key** | Optional Google AI Studio key for smart replies | `""` |
| **AI Persona Prompt** | Custom instructions directing how Gemini responds | Included |
| **Cooldown Minutes** | Rate limit per sender to avoid repetitive spam | `15` |
| **Ignore Groups** | Prevents replying in group chats | `true` |
| **Mobile Self Commands** | Allows `.away on` / `.away off` self-messages | `true` |

---

## 📱 Mobile Commands (Direct from WhatsApp)

You can send commands to your own number or "Saved Messages" chat:
- `.away on` &rarr; Turns Away Mode ON
- `.away off` &rarr; Turns Away Mode OFF (pauses auto-replies)
- `.status` &rarr; Checks whether the bot is active and which mode is selected

---

## 🔒 Privacy & Security

- Runs 100% locally on your machine.
- Your session tokens remain inside `.wwebjs_auth/` on your computer.
- No third-party servers see your messages.
