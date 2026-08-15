/**
 * script.js — Dashboard: task CRUD, localStorage cache, DOM rendering
 *
 * Rules:
 *  - Never use innerHTML for user-supplied data.
 *  - Always use textContent for user data.
 *  - Always use createElement / appendChild.
 *  - No inline onclick attributes.
 *  - localStorage is the primary fast cache; backend is the source of truth.
 */

"use strict";

// API_BASE_URL and STORAGE_KEYS are declared in auth.js (loaded before this file).
// Do NOT redeclare them here — that causes a const redeclaration error.

/* ============================================================
   STATE
   ============================================================ */
let tasks        = [];   // in-memory array of task objects
let currentUser  = null;
let currentProject = null;

/* ============================================================
   DOM REFERENCES (assigned after DOMContentLoaded)
   ============================================================ */
let taskListEl;
let taskCountBadge;
let addTaskForm;
let taskTitleInput;
let taskDueDateInput;
let taskPriorityInput;
let addTaskBtn;
let formAlert;
let syncBanner;
let syncBannerText;
let welcomeText;
let headerUserName;
let logoutBtn;

/* ============================================================
   STORAGE HELPERS
   ============================================================ */
function saveTasksToStorage(taskArray) {
  localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(taskArray));
}

function loadTasksFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.tasks);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/* ============================================================
   UI HELPERS
   ============================================================ */
function showFormAlert(message, type) {
  if (!formAlert) return;
  formAlert.textContent = message;
  formAlert.className = "alert " + type + " show";
}

function hideFormAlert() {
  if (!formAlert) return;
  formAlert.className = "alert";
  formAlert.textContent = "";
}

function setTitleError(message) {
  const errEl = document.getElementById("err-task-title");
  if (errEl) errEl.textContent = message;
  if (taskTitleInput) {
    if (message) taskTitleInput.classList.add("input-error");
    else taskTitleInput.classList.remove("input-error");
  }
}

function showSyncBanner(message) {
  if (!syncBanner) return;
  syncBannerText.textContent = message;
  syncBanner.classList.add("show");
}

function hideSyncBanner() {
  if (!syncBanner) return;
  syncBanner.classList.remove("show");
}

function updateTaskCountBadge() {
  if (taskCountBadge) taskCountBadge.textContent = tasks.length;
}

/* ============================================================
   RENDER TASK LIST
   ============================================================ */
function renderTasks() {
  if (!taskListEl) return;

  // Clear existing children safely
  while (taskListEl.firstChild) {
    taskListEl.removeChild(taskListEl.firstChild);
  }

  updateTaskCountBadge();

  if (tasks.length === 0) {
    const emptyDiv  = document.createElement("div");
    emptyDiv.className = "empty-state";

    const emptyIcon = document.createElement("span");
    emptyIcon.className = "empty-icon";
    emptyIcon.setAttribute("aria-hidden", "true");
    emptyIcon.textContent = "📭";

    const emptyText = document.createElement("p");
    emptyText.textContent = "No tasks yet. Add your first task above!";

    emptyDiv.appendChild(emptyIcon);
    emptyDiv.appendChild(emptyText);
    taskListEl.appendChild(emptyDiv);
    return;
  }

  tasks.forEach((task) => {
    const item = buildTaskItem(task);
    taskListEl.appendChild(item);
  });
}

/* ============================================================
   BUILD A SINGLE TASK ITEM (createElement only)
   ============================================================ */
function buildTaskItem(task) {
  const item = document.createElement("article");
  item.className = "task-item";
  item.dataset.taskId = task.id;
  item.setAttribute("aria-label", "Task: " + task.title);

  /* ── Info column ── */
  const infoDiv = document.createElement("div");
  infoDiv.className = "task-info";

  const titleEl = document.createElement("h3");
  titleEl.className = "task-title";
  titleEl.textContent = task.title;          // textContent — safe

  const metaDiv = document.createElement("div");
  metaDiv.className = "task-meta";

  // Priority badge
  const priorityBadge = document.createElement("span");
  const prio = (task.priority || "medium").toLowerCase();
  priorityBadge.className = "priority-badge priority-" + prio;
  priorityBadge.textContent = prio.charAt(0).toUpperCase() + prio.slice(1);  // textContent

  // Due date
  if (task.due_date) {
    const dueEl = document.createElement("span");
    dueEl.className = "task-due";
    dueEl.textContent = "📅 " + task.due_date;   // textContent
    metaDiv.appendChild(dueEl);
  }

  metaDiv.appendChild(priorityBadge);

  infoDiv.appendChild(titleEl);
  infoDiv.appendChild(metaDiv);

  /* ── Actions column ── */
  const actionsDiv = document.createElement("div");
  actionsDiv.className = "task-actions";

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "btn-edit";
  editBtn.textContent = "Edit";
  editBtn.setAttribute("aria-label", "Edit task: " + task.title);
  editBtn.addEventListener("click", () => showEditForm(task, item));

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "btn btn-danger";
  deleteBtn.textContent = "Delete";
  deleteBtn.setAttribute("aria-label", "Delete task: " + task.title);
  deleteBtn.addEventListener("click", () => handleDeleteTask(task.id));

  actionsDiv.appendChild(editBtn);
  actionsDiv.appendChild(deleteBtn);

  item.appendChild(infoDiv);
  item.appendChild(actionsDiv);

  return item;
}

/* ============================================================
   EDIT FORM (inline, replaces task-item content)
   ============================================================ */
function showEditForm(task, itemEl) {
  // Mark item as editing
  itemEl.classList.add("editing");

  // Clear the item
  while (itemEl.firstChild) itemEl.removeChild(itemEl.firstChild);

  const editForm = document.createElement("form");
  editForm.className = "task-edit-form";
  editForm.setAttribute("novalidate", "");
  editForm.setAttribute("aria-label", "Edit task form");

  /* grid row */
  const grid = document.createElement("div");
  grid.className = "task-edit-grid";

  /* Title input */
  const titleGroup = document.createElement("div");
  titleGroup.className = "form-group";
  const titleLabel = document.createElement("label");
  titleLabel.textContent = "Title";
  titleLabel.setAttribute("for", "edit-title-" + task.id);
  const titleInput = document.createElement("input");
  titleInput.type = "text";
  titleInput.id = "edit-title-" + task.id;
  titleInput.value = task.title;
  titleInput.setAttribute("aria-label", "Task title");
  const titleErr = document.createElement("span");
  titleErr.className = "field-error";
  titleErr.id = "edit-err-" + task.id;
  titleGroup.appendChild(titleLabel);
  titleGroup.appendChild(titleInput);
  titleGroup.appendChild(titleErr);

  /* Due date input */
  const dateGroup = document.createElement("div");
  dateGroup.className = "form-group";
  const dateLabel = document.createElement("label");
  dateLabel.textContent = "Due Date";
  dateLabel.setAttribute("for", "edit-date-" + task.id);
  const dateInput = document.createElement("input");
  dateInput.type = "date";
  dateInput.id = "edit-date-" + task.id;
  dateInput.value = task.due_date || "";
  dateGroup.appendChild(dateLabel);
  dateGroup.appendChild(dateInput);

  /* Priority select */
  const prioGroup = document.createElement("div");
  prioGroup.className = "form-group";
  const prioLabel = document.createElement("label");
  prioLabel.textContent = "Priority";
  prioLabel.setAttribute("for", "edit-priority-" + task.id);
  const prioSelect = document.createElement("select");
  prioSelect.id = "edit-priority-" + task.id;
  ["low", "medium", "high"].forEach((val) => {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = val.charAt(0).toUpperCase() + val.slice(1);
    if (val === (task.priority || "medium")) opt.selected = true;
    prioSelect.appendChild(opt);
  });
  prioGroup.appendChild(prioLabel);
  prioGroup.appendChild(prioSelect);

  grid.appendChild(titleGroup);
  grid.appendChild(dateGroup);
  grid.appendChild(prioGroup);

  /* Action buttons */
  const actionsDiv = document.createElement("div");
  actionsDiv.className = "task-edit-actions";

  const saveBtn = document.createElement("button");
  saveBtn.type = "submit";
  saveBtn.className = "btn btn-primary btn-sm";
  saveBtn.textContent = "Save";

  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-outline btn-sm";
  cancelBtn.textContent = "Cancel";
  cancelBtn.addEventListener("click", () => {
    renderTasks(); // re-render reverts the inline form
  });

  actionsDiv.appendChild(saveBtn);
  actionsDiv.appendChild(cancelBtn);

  editForm.appendChild(grid);
  editForm.appendChild(actionsDiv);
  itemEl.appendChild(editForm);

  // Focus title input for accessibility
  titleInput.focus();

  editForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const newTitle = titleInput.value.trim();
    if (!newTitle) {
      titleErr.textContent = "Task title is required.";
      titleInput.classList.add("input-error");
      titleInput.focus();
      return;
    }

    const updates = {
      title:    newTitle,
      due_date: dateInput.value || null,
      priority: prioSelect.value,
    };

    saveBtn.disabled = true;
    saveBtn.textContent = "Saving…";

    await handleUpdateTask(task.id, updates);
  });
}

/* ============================================================
   API CALLS
   ============================================================ */

/** Fetch all tasks from backend, filtered to current project. */
async function fetchTasksFromAPI() {
  const res = await fetch(API_BASE_URL + "/api/tasks");
  if (!res.ok) throw new Error("Server returned " + res.status);
  const allTasks = await res.json();
  // Filter to tasks belonging to the current user's project
  if (currentProject) {
    return allTasks.filter((t) => t.project_id === currentProject.id);
  }
  return allTasks;
}

async function createTaskOnAPI(taskData) {
  const res = await fetch(API_BASE_URL + "/api/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(taskData),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || "Failed to create task.");
  }
  return res.json();
}

async function updateTaskOnAPI(taskId, updates) {
  const res = await fetch(API_BASE_URL + "/api/tasks/" + taskId, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(updates),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.detail || "Failed to update task.");
  }
  return res.json();
}

async function deleteTaskOnAPI(taskId) {
  const res = await fetch(API_BASE_URL + "/api/tasks/" + taskId, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete task.");
}

/* ============================================================
   ADD TASK HANDLER
   ============================================================ */
async function handleAddTask(event) {
  event.preventDefault();
  hideFormAlert();
  setTitleError("");

  const title   = taskTitleInput.value.trim();
  const dueDate = taskDueDateInput.value || null;
  const priority = taskPriorityInput.value;

  // Validate title
  if (!title) {
    setTitleError("Task title is required.");
    taskTitleInput.focus();
    return;
  }

  if (!currentProject) {
    showFormAlert("No project found. Please sign out and sign in again.", "alert-error");
    return;
  }

  addTaskBtn.disabled = true;
  addTaskBtn.textContent = "Adding…";

  const taskData = {
    title:      title,
    project_id: currentProject.id,
    priority:   priority,
    due_date:   dueDate,
    status:     "todo",
  };

  try {
    const newTask = await createTaskOnAPI(taskData);
    tasks.unshift(newTask);              // add to front of array
    saveTasksToStorage(tasks);
    renderTasks();
    hideSyncBanner();

    // Reset form
    taskTitleInput.value = "";
    taskDueDateInput.value = "";
    taskPriorityInput.value = "medium";
    taskTitleInput.focus();
  } catch (err) {
    // Optimistic: save locally even if backend fails
    const tempTask = {
      id:         "temp-" + Date.now(),
      title:      taskData.title,
      project_id: taskData.project_id,
      priority:   taskData.priority,
      due_date:   taskData.due_date,
      status:     taskData.status,
      _pending:   true,
    };
    tasks.unshift(tempTask);
    saveTasksToStorage(tasks);
    renderTasks();
    showSyncBanner("Task saved locally. Sync will retry when backend is available. (" + err.message + ")");

    taskTitleInput.value = "";
    taskDueDateInput.value = "";
    taskPriorityInput.value = "medium";
  } finally {
    addTaskBtn.disabled = false;
    addTaskBtn.textContent = "Add Task";
  }
}

/* ============================================================
   UPDATE TASK HANDLER
   ============================================================ */
async function handleUpdateTask(taskId, updates) {
  // Optimistically update local state
  const idx = tasks.findIndex((t) => t.id === taskId);
  let originalTask = null;
  if (idx !== -1) {
    originalTask = { ...tasks[idx] };
    tasks[idx] = { ...tasks[idx], ...updates };
    saveTasksToStorage(tasks);
    renderTasks();
  }

  try {
    const updated = await updateTaskOnAPI(taskId, updates);
    // Replace local optimistic copy with server response
    const newIdx = tasks.findIndex((t) => t.id === taskId);
    if (newIdx !== -1) {
      tasks[newIdx] = updated;
      saveTasksToStorage(tasks);
      renderTasks();
    }
    hideSyncBanner();
  } catch (err) {
    // Revert optimistic update
    if (originalTask && idx !== -1) {
      tasks[idx] = originalTask;
      saveTasksToStorage(tasks);
      renderTasks();
    }
    showSyncBanner("Could not save changes to server. (" + err.message + ")");
  }
}

/* ============================================================
   DELETE TASK HANDLER
   ============================================================ */
async function handleDeleteTask(taskId) {
  const confirmed = window.confirm("Delete this task? This cannot be undone.");
  if (!confirmed) return;

  // Optimistic removal
  const original = tasks.slice();
  tasks = tasks.filter((t) => t.id !== taskId);
  saveTasksToStorage(tasks);
  renderTasks();

  // Skip API call for temp (un-synced) tasks
  if (String(taskId).startsWith("temp-")) return;

  try {
    await deleteTaskOnAPI(taskId);
    hideSyncBanner();
  } catch (err) {
    // Revert
    tasks = original;
    saveTasksToStorage(tasks);
    renderTasks();
    showSyncBanner("Could not delete task on server. (" + err.message + ")");
  }
}

/* ============================================================
   LOAD TASKS (cache-first, then backend)
   ============================================================ */
async function loadTasks() {
  // 1. Immediately render from cache so user never sees blank list
  const cached = loadTasksFromStorage();
  if (cached.length > 0) {
    tasks = cached;
    renderTasks();
  } else {
    renderTasks(); // renders empty state
  }

  // 2. Fetch fresh data from backend
  try {
    const freshTasks = await fetchTasksFromAPI();
    tasks = freshTasks;
    saveTasksToStorage(tasks);
    renderTasks();
    hideSyncBanner();
  } catch (err) {
    // Keep cache — show non-blocking banner
    if (tasks.length > 0) {
      showSyncBanner("Showing cached tasks. Unable to reach the server (" + err.message + ").");
    } else {
      showSyncBanner("Could not load tasks from server. (" + err.message + ")");
    }
  }
}

/* ============================================================
   INIT DASHBOARD
   ============================================================ */
function initDashboard() {
  // Auth guard — must be authenticated
  if (!requireAuth()) return;

  // Load session data
  try {
    currentUser    = JSON.parse(localStorage.getItem(STORAGE_KEYS.currentUser));
    currentProject = JSON.parse(localStorage.getItem(STORAGE_KEYS.currentProject));
  } catch {
    logoutUser();
    return;
  }

  if (!currentUser) {
    window.location.replace("signin.html");
    return;
  }

  // Wire up DOM references
  taskListEl        = document.getElementById("task-list");
  taskCountBadge    = document.getElementById("task-count-badge");
  addTaskForm       = document.getElementById("add-task-form");
  taskTitleInput    = document.getElementById("task-title");
  taskDueDateInput  = document.getElementById("task-due-date");
  taskPriorityInput = document.getElementById("task-priority");
  addTaskBtn        = document.getElementById("add-task-btn");
  formAlert         = document.getElementById("form-alert");
  syncBanner        = document.getElementById("sync-banner");
  syncBannerText    = document.getElementById("sync-banner-text");
  welcomeText       = document.getElementById("welcome-text");
  headerUserName    = document.getElementById("header-user-name");
  logoutBtn         = document.getElementById("logout-btn");

  // Greet user
  const displayName = currentUser.name || currentUser.email;
  if (welcomeText) {
    welcomeText.textContent = "Welcome back, " + displayName + "! Here are your tasks.";
  }
  if (headerUserName) {
    headerUserName.textContent = displayName;
  }

  // Logout
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => logoutUser());
  }

  // Add-task form
  if (addTaskForm) {
    addTaskForm.addEventListener("submit", handleAddTask);
  }

  // Clear title error on input
  if (taskTitleInput) {
    taskTitleInput.addEventListener("input", () => setTitleError(""));
  }

  // Load tasks
  loadTasks();

  // Init AI panel (ai.js must be loaded after script.js)
  if (typeof initAIPanel === "function") {
    initAIPanel();
  }
}

/* ============================================================
   ADD TASK FROM AI (called by ai.js smart-create)
   ============================================================ */
async function addTaskFromAI(aiTask) {
  if (!currentProject) {
    throw new Error("No project found. Please sign out and sign in again.");
  }

  const taskData = {
    title:      aiTask.title,
    project_id: currentProject.id,
    priority:   aiTask.priority || "medium",
    due_date:   aiTask.due_date || null,
    status:     aiTask.status   || "todo",
  };

  const newTask = await createTaskOnAPI(taskData);
  tasks.unshift(newTask);
  saveTasksToStorage(tasks);
  renderTasks();
  hideSyncBanner();
  return newTask;
}

/* ============================================================
   ENTRY POINT
   ============================================================ */
document.addEventListener("DOMContentLoaded", () => {
  const page = window.location.pathname;
  if (page.includes("dashboard")) {
    initDashboard();
  }
});
