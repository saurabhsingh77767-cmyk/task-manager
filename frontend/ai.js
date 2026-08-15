/**
 * ai.js — Groq LLM features for Task Manager
 *
 * Features:
 *  1. Task Suggest   — title type karo, AI suggest kare priority + due_date
 *  2. Smart Create   — natural language se task banao
 *  3. Task Summary   — saare tasks ka AI summary
 *  4. Chatbot        — task manager assistant
 *
 * Depends on: config.js (API_BASE_URL), auth.js (STORAGE_KEYS), script.js (tasks array)
 */

"use strict";

/* ============================================================
   STATE
   ============================================================ */
let chatHistory = [];      // { role, content }[]
let smartTaskPreview = null; // last smart-create result

/* ============================================================
   HELPERS
   ============================================================ */
function aiApiUrl(path) {
  return API_BASE_URL + "/api/ai" + path;
}

function showEl(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add("show");
}

function hideEl(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove("show");
}

function setElText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function setDisabled(id, val) {
  const el = document.getElementById(id);
  if (el) el.disabled = val;
}

/* ============================================================
   1. TASK SUGGEST
   User types a task title and clicks "✨ AI Suggest" —
   AI fills in priority and due_date.
   ============================================================ */
async function handleAISuggest() {
  const titleInput = document.getElementById("task-title");
  const resultEl   = document.getElementById("ai-suggest-result");
  const btn        = document.getElementById("btn-ai-suggest");

  const title = titleInput ? titleInput.value.trim() : "";
  if (!title) {
    if (resultEl) {
      resultEl.textContent = "Please enter a task title first.";
      resultEl.classList.add("show");
    }
    return;
  }

  btn.disabled = true;
  btn.textContent = "Thinking…";
  if (resultEl) resultEl.classList.remove("show");

  try {
    const res = await fetch(aiApiUrl("/suggest"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "AI request failed.");
    }

    const data = await res.json();

    // Auto-fill priority dropdown
    const prioSelect = document.getElementById("task-priority");
    if (prioSelect && data.priority) {
      prioSelect.value = data.priority;
    }

    // Auto-fill due date
    const dueDateInput = document.getElementById("task-due-date");
    if (dueDateInput && data.due_date) {
      dueDateInput.value = data.due_date;
    }

    // Show reasoning
    if (resultEl) {
      const prio = data.priority
        ? data.priority.charAt(0).toUpperCase() + data.priority.slice(1)
        : "Medium";
      const due  = data.due_date || "No due date";
      resultEl.textContent = `✨ ${prio} priority · ${due} — ${data.reasoning}`;
      resultEl.classList.add("show");
    }
  } catch (err) {
    if (resultEl) {
      resultEl.textContent = "⚠️ " + err.message;
      resultEl.classList.add("show");
    }
  } finally {
    btn.disabled = false;
    btn.textContent = "✨ AI Suggest";
  }
}

/* ============================================================
   2. SMART CREATE
   User types natural language, AI converts it to a task.
   ============================================================ */
async function handleSmartCreate() {
  const input   = document.getElementById("smart-create-input");
  const preview = document.getElementById("smart-create-preview");
  const addBtn  = document.getElementById("btn-smart-add");
  const btn     = document.getElementById("btn-smart-create");

  const text = input ? input.value.trim() : "";
  if (!text) return;

  btn.disabled = true;
  btn.textContent = "Thinking…";
  if (preview) preview.classList.remove("show");
  if (addBtn)  addBtn.classList.remove("show");

  try {
    const res = await fetch(aiApiUrl("/smart-create"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Smart create failed.");
    }

    const data = await res.json();
    smartTaskPreview = data;

    // Show preview
    if (preview) {
      // Use textContent for each part — no innerHTML with user data
      while (preview.firstChild) preview.removeChild(preview.firstChild);

      const line1 = document.createElement("div");
      const b1 = document.createElement("strong");
      b1.textContent = "Title: ";
      line1.appendChild(b1);
      line1.appendChild(document.createTextNode(data.title));

      const line2 = document.createElement("div");
      const b2 = document.createElement("strong");
      b2.textContent = "Priority: ";
      line2.appendChild(b2);
      line2.appendChild(document.createTextNode(
        data.priority.charAt(0).toUpperCase() + data.priority.slice(1)
      ));

      const line3 = document.createElement("div");
      const b3 = document.createElement("strong");
      b3.textContent = "Due Date: ";
      line3.appendChild(b3);
      line3.appendChild(document.createTextNode(data.due_date || "Not set"));

      preview.appendChild(line1);
      preview.appendChild(line2);
      preview.appendChild(line3);
      preview.classList.add("show");
    }

    if (addBtn) addBtn.classList.add("show");

  } catch (err) {
    if (preview) {
      while (preview.firstChild) preview.removeChild(preview.firstChild);
      const errMsg = document.createElement("span");
      errMsg.textContent = "⚠️ " + err.message;
      preview.appendChild(errMsg);
      preview.classList.add("show");
    }
  } finally {
    btn.disabled = false;
    btn.textContent = "✨ Create";
  }
}

/** Add the smart-previewed task to the task list */
async function handleSmartAddTask() {
  if (!smartTaskPreview) return;

  const addBtn = document.getElementById("btn-smart-add");
  if (addBtn) { addBtn.disabled = true; addBtn.textContent = "Adding…"; }

  try {
    // Use the global addTaskFromData function exposed by script.js
    await addTaskFromAI(smartTaskPreview);

    // Reset
    const input   = document.getElementById("smart-create-input");
    const preview = document.getElementById("smart-create-preview");
    if (input)   input.value = "";
    if (preview) preview.classList.remove("show");
    if (addBtn)  { addBtn.classList.remove("show"); addBtn.disabled = false; addBtn.textContent = "✅ Add This Task"; }
    smartTaskPreview = null;
  } catch (err) {
    if (addBtn) { addBtn.disabled = false; addBtn.textContent = "✅ Add This Task"; }
  }
}

/* ============================================================
   3. TASK SUMMARY
   ============================================================ */
async function handleGetSummary() {
  const summaryEl = document.getElementById("ai-summary-text");
  const btn       = document.getElementById("btn-get-summary");

  if (btn) { btn.disabled = true; btn.textContent = "Generating…"; }
  if (summaryEl) summaryEl.classList.remove("show");

  try {
    // tasks is the global array from script.js
    const taskList = typeof tasks !== "undefined" ? tasks : [];

    const res = await fetch(aiApiUrl("/summary"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tasks: taskList }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Summary failed.");
    }

    const data = await res.json();
    if (summaryEl) {
      summaryEl.textContent = data.summary;   // textContent — safe
      summaryEl.classList.add("show");
    }
  } catch (err) {
    if (summaryEl) {
      summaryEl.textContent = "⚠️ " + err.message;
      summaryEl.classList.add("show");
    }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = "📊 Get Summary"; }
  }
}

/* ============================================================
   4. CHATBOT
   ============================================================ */
function appendChatBubble(role, text) {
  const container = document.getElementById("chat-messages");
  if (!container) return;

  // Hide typing indicator first
  const typingEl = document.getElementById("chat-typing");
  if (typingEl) typingEl.classList.remove("show");

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble " + (
    role === "user"      ? "chat-bubble-user" :
    role === "assistant" ? "chat-bubble-assistant" :
                           "chat-bubble-system"
  );
  bubble.textContent = text;    // textContent — never innerHTML
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
}

function showTyping() {
  const typingEl = document.getElementById("chat-typing");
  if (typingEl) {
    typingEl.classList.add("show");
    const container = document.getElementById("chat-messages");
    if (container) container.scrollTop = container.scrollHeight;
  }
}

async function handleChatSend() {
  const input   = document.getElementById("chat-input");
  const sendBtn = document.getElementById("btn-chat-send");

  const message = input ? input.value.trim() : "";
  if (!message) return;

  // Show user bubble
  appendChatBubble("user", message);
  if (input) input.value = "";

  // Add to history
  chatHistory.push({ role: "user", content: message });

  // Disable input while waiting
  if (input)   input.disabled = true;
  if (sendBtn) sendBtn.disabled = true;
  showTyping();

  try {
    const taskList = typeof tasks !== "undefined" ? tasks : [];

    const res = await fetch(aiApiUrl("/chat"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message,
        history: chatHistory.slice(-6),
        tasks: taskList,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || "Chat failed.");
    }

    const data = await res.json();
    appendChatBubble("assistant", data.reply);
    chatHistory.push({ role: "assistant", content: data.reply });

  } catch (err) {
    appendChatBubble("system", "⚠️ " + err.message);
  } finally {
    if (input)   { input.disabled = false; input.focus(); }
    if (sendBtn) sendBtn.disabled = false;
    // Hide typing if still showing
    const typingEl = document.getElementById("chat-typing");
    if (typingEl) typingEl.classList.remove("show");
  }
}

/* ============================================================
   INIT AI PANEL — wire up all buttons
   ============================================================ */
function initAIPanel() {
  // 1. Suggest button
  const suggestBtn = document.getElementById("btn-ai-suggest");
  if (suggestBtn) {
    suggestBtn.addEventListener("click", handleAISuggest);
  }

  // 2. Smart Create
  const smartBtn = document.getElementById("btn-smart-create");
  if (smartBtn) {
    smartBtn.addEventListener("click", handleSmartCreate);
  }

  // Smart Create — Enter key in input
  const smartInput = document.getElementById("smart-create-input");
  if (smartInput) {
    smartInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); handleSmartCreate(); }
    });
  }

  // Smart Add button
  const smartAddBtn = document.getElementById("btn-smart-add");
  if (smartAddBtn) {
    smartAddBtn.addEventListener("click", handleSmartAddTask);
  }

  // 3. Summary
  const summaryBtn = document.getElementById("btn-get-summary");
  if (summaryBtn) {
    summaryBtn.addEventListener("click", handleGetSummary);
  }

  // 4. Chat
  const chatSendBtn = document.getElementById("btn-chat-send");
  if (chatSendBtn) {
    chatSendBtn.addEventListener("click", handleChatSend);
  }

  const chatInput = document.getElementById("chat-input");
  if (chatInput) {
    chatInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); handleChatSend(); }
    });
  }

  // Welcome message in chat
  appendChatBubble("system", "Hi! I'm your AI assistant. Ask me anything about your tasks.");
}
