/**
 * CONNECT OS — Connect AI Assistant (Chat, Summarization, OS Navigation & Control)
 */
import { apiRequest } from "../api.js";
import { osState, pushNotification } from "../state.js";
import { launchApp } from "./registry.js";
import { updatePreference } from "../desktop.js";
import { openSpotlight } from "../spotlight.js";
import { SF } from "../sf-icons.js";

export function mountAIAssistant(container, winObj, launchArgs = {}) {
  let chats = [];
  let activeChatId = null;
  let messages = [];

  container.innerHTML = `
    <div class="app-split">
      <aside class="app-sidebar">
        <button class="cos-btn-primary btn-sm mb-2 w-100" id="ai-new-chat">+ New Chat</button>
        <div class="app-sidebar-title">Conversations</div>
        <div id="ai-chat-list" class="d-flex flex-column gap-1"></div>
      </aside>
      <div class="app-main">
        <div class="app-toolbar">
          <div class="fw-bold small d-flex align-items-center gap-2"><span style="color:var(--accent)">${SF.sparkles(15)}</span> Connect AI &mdash; Assistant</div>
          <div class="d-flex gap-1 flex-wrap">
            <button class="cos-btn-ghost" data-quick="Open Terminal">Open Terminal</button>
            <button class="cos-btn-ghost" data-quick="Show my workspace stats">Workspace Stats</button>
            <button class="cos-btn-ghost" data-quick="What keyboard shortcuts exist?">Shortcuts</button>
          </div>
        </div>
        <div class="ai-messages" id="ai-messages"></div>
        <form id="ai-form" class="p-2 border-top d-flex gap-2" style="border-color:var(--border-subtle) !important">
          <input type="text" id="ai-input" class="form-control cos-input" placeholder="Ask anything, paste 'summarize: ...', or say 'open calculator'..." autocomplete="off" />
          <button type="submit" class="cos-btn-primary px-3" id="ai-send-btn">Send</button>
        </form>
      </div>
    </div>
  `;

  const listEl = container.querySelector("#ai-chat-list");
  const msgEl = container.querySelector("#ai-messages");
  const inputEl = container.querySelector("#ai-input");

  async function loadChats() {
    try {
      const res = await apiRequest("/api/ai/chats");
      chats = res.chats || [];
    } catch {
      chats = [];
    }
    renderChatList();
    if (!activeChatId && chats.length > 0 && !launchArgs.prompt) {
      selectChat(chats[0].id);
    } else if (messages.length === 0) {
      renderMessages();
    }
  }

  function renderChatList() {
    listEl.innerHTML =
      chats.length === 0
        ? `<div class="small text-secondary px-2">No saved chats yet.</div>`
        : chats
            .map(
              (c) => `
          <div class="d-flex align-items-center gap-1">
            <button class="app-nav-btn flex-1 text-truncate ${c.id === activeChatId ? "active" : ""}" data-cid="${c.id}" style="flex:1">${c.title}</button>
            <button class="cos-btn-ghost px-2 py-1" data-del-cid="${c.id}" title="Delete">&times;</button>
          </div>`
            )
            .join("");

    listEl.querySelectorAll("[data-cid]").forEach((btn) => {
      btn.onclick = () => selectChat(btn.dataset.cid);
    });
    listEl.querySelectorAll("[data-del-cid]").forEach((btn) => {
      btn.onclick = async () => {
        await apiRequest(`/api/ai/chats/${btn.dataset.delCid}`, { method: "DELETE" });
        if (activeChatId === btn.dataset.delCid) {
          activeChatId = null;
          messages = [];
        }
        loadChats();
      };
    });
  }

  function selectChat(cid) {
    const c = chats.find((x) => x.id === cid);
    if (!c) return;
    activeChatId = cid;
    messages = c.messages || [];
    renderChatList();
    renderMessages();
  }

  function formatMarkdown(text) {
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\n/g, "<br/>");
  }

  function renderMessages() {
    if (messages.length === 0) {
      msgEl.innerHTML = `
        <div class="text-center my-auto p-4">
          <div class="d-inline-flex align-items-center justify-content-center rounded-circle text-white mb-2" style="width:54px;height:54px;background:linear-gradient(135deg,#34d399,#059669)">${SF.sparkles(26)}</div>
          <h5 class="fw-bold mt-2">Hello, ${osState.user?.display_name || "Explorer"}!</h5>
          <p class="small text-secondary mb-3">I can answer questions, summarize text, compute math, and control CONNECT OS apps &amp; settings.</p>
          <div class="d-flex flex-wrap justify-content-center gap-2">
            <button class="cos-btn-ghost" data-seed="Switch to light mode">Switch to light mode</button>
            <button class="cos-btn-ghost" data-seed="Open File Manager">Open File Manager</button>
            <button class="cos-btn-ghost" data-seed="calculate (256 * 12) / 4">Calculate (256 * 12) / 4</button>
          </div>
        </div>
      `;
      msgEl.querySelectorAll("[data-seed]").forEach((b) => {
        b.onclick = () => sendPrompt(b.dataset.seed);
      });
      return;
    }

    msgEl.innerHTML = messages
      .map(
        (m) => `
      <div class="ai-bubble ${m.role}">
        <div>${formatMarkdown(m.text)}</div>
      </div>`
      )
      .join("");
    msgEl.scrollTop = msgEl.scrollHeight;
  }

  function executeActions(actions = []) {
    actions.forEach((act) => {
      if (act.type === "open_app") launchApp(act.appId);
      else if (act.type === "set_theme") updatePreference({ theme: act.theme });
      else if (act.type === "set_dnd") updatePreference({ dnd_enabled: act.enabled });
      else if (act.type === "open_spotlight") openSpotlight();
      else if (act.type === "lock_screen") {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "l", altKey: true }));
      }
    });
  }

  async function sendPrompt(text) {
    const clean = text.trim();
    if (!clean) return;
    messages.push({ role: "user", text: clean });
    renderMessages();
    inputEl.value = "";

    try {
      const res = await apiRequest("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({ message: clean, chat_id: activeChatId }),
      });
      activeChatId = res.chat_id;
      messages.push({ role: "assistant", text: res.reply, actions: res.actions || [] });
      renderMessages();
      if (res.actions && res.actions.length > 0) executeActions(res.actions);
      loadChats();
    } catch (err) {
      messages.push({ role: "assistant", text: `Offline or API error: ${err.message}` });
      renderMessages();
      pushNotification({ title: "Connect AI", body: err.message, app: "Connect AI" });
    }
  }

  winObj.onLaunchArgs = (args) => {
    if (args.prompt) sendPrompt(args.prompt);
  };

  container.querySelector("#ai-form").onsubmit = (e) => {
    e.preventDefault();
    sendPrompt(inputEl.value);
  };
  container.querySelector("#ai-new-chat").onclick = () => {
    activeChatId = null;
    messages = [];
    renderChatList();
    renderMessages();
  };
  container.querySelectorAll("[data-quick]").forEach((b) => {
    b.onclick = () => sendPrompt(b.dataset.quick);
  });

  loadChats().then(() => {
    if (launchArgs.prompt) sendPrompt(launchArgs.prompt);
  });
}
