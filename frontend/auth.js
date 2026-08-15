/**
 * auth.js — Authentication logic for Task Manager
 *
 * Backend reality:
 *  - No JWT, no password field on the server.
 *  - POST /users  → creates a user (email + name only).
 *  - GET  /users  → list all users (used for sign-in lookup by email).
 *  - POST /projects → creates a default project for the new user.
 *
 * Strategy:
 *  - Registration: POST /users, then POST /projects to create a default
 *    project, store user + project in localStorage, redirect to signin.
 *  - Login: GET /users, find user by email, verify the stored password hash
 *    (bcrypt-style simulation with btoa), store session, redirect to dashboard.
 *  - Password is stored as a base64 hash in localStorage keyed by email.
 *    It never leaves the browser.
 */

"use strict";

// API_BASE_URL comes from config.js (loaded before this script)
const API_BASE_URL = (typeof APP_CONFIG !== "undefined")
  ? APP_CONFIG.API_BASE_URL
  : "http://127.0.0.1:8000";

/* ============================================================
   STORAGE KEYS
   ============================================================ */
const STORAGE_KEYS = {
  currentUser:    "taskManager_currentUser",    // { id, email, name }
  currentProject: "taskManager_currentProject", // { id, name, owner_id }
  tasks:          "taskManagerTasks",
  passwords:      "taskManager_passwords",      // { email: hashedPw }
};

/* ============================================================
   HELPERS
   ============================================================ */

/** Lightweight password "hash" — base64 of email+password+salt. */
function hashPassword(email, password) {
  return btoa(encodeURIComponent(email + "|" + password + "|tm2026"));
}

function getStoredPasswords() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.passwords) || "{}");
  } catch {
    return {};
  }
}

function storePassword(email, password) {
  const passwords = getStoredPasswords();
  passwords[email] = hashPassword(email, password);
  localStorage.setItem(STORAGE_KEYS.passwords, JSON.stringify(passwords));
}

function verifyPassword(email, password) {
  const passwords = getStoredPasswords();
  return passwords[email] === hashPassword(email, password);
}

/** Show or hide an alert element. */
function showAlert(elementId, message, type) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = message;
  el.className = "alert " + type + " show";
}

function hideAlert(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.className = "alert";
  el.textContent = "";
}

/** Show/clear a field-level error. */
function setFieldError(errorId, inputId, message) {
  const errEl = document.getElementById(errorId);
  const inputEl = document.getElementById(inputId);
  if (errEl) errEl.textContent = message;
  if (inputEl) {
    if (message) {
      inputEl.classList.add("input-error");
    } else {
      inputEl.classList.remove("input-error");
    }
  }
}

function clearFieldError(errorId, inputId) {
  setFieldError(errorId, inputId, "");
}

/** Validate email format. */
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/** Return current logged-in user or null. */
function getCurrentUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.currentUser);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Return current project or null. */
function getCurrentProject() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.currentProject);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/* ============================================================
   REGISTER USER
   ============================================================ */
async function registerUser(name, email, password) {
  // 1. Create user on backend
  const res = await fetch(API_BASE_URL + "/api/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), name: name.trim() }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const detail = data.detail || "Registration failed. Please try again.";
    // 409 = email already registered on backend
    if (res.status === 409) {
      throw new Error("This email is already registered. Please sign in.");
    }
    throw new Error(detail);
  }

  const user = await res.json();

  // 2. Create a default project for the user
  const projRes = await fetch(API_BASE_URL + "/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "My Tasks",
      description: "Default project",
      owner_id: user.id,
    }),
  });

  if (!projRes.ok) {
    throw new Error("User created but failed to set up default project.");
  }

  const project = await projRes.json();

  // 3. Store password locally (never leaves browser)
  storePassword(email.trim(), password);

  // 4. Store user + project in localStorage so sign-in can find it
  //    (We do NOT auto-login here — user must sign in explicitly.)
  const registered = JSON.parse(localStorage.getItem("taskManager_registered") || "[]");
  registered.push({ userId: user.id, email: email.trim(), projectId: project.id });
  localStorage.setItem("taskManager_registered", JSON.stringify(registered));

  return { user, project };
}

/* ============================================================
   LOGIN USER
   ============================================================ */
async function loginUser(email, password) {
  // 1. Verify password against locally stored hash
  if (!verifyPassword(email.trim(), password)) {
    throw new Error("Invalid email or password. Please try again.");
  }

  // 2. Fetch all users from backend, find matching email
  const res = await fetch(API_BASE_URL + "/api/users");
  if (!res.ok) {
    throw new Error("Unable to reach the server. Please check that the backend is running.");
  }

  const users = await res.json();
  const user = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());

  if (!user) {
    throw new Error("Account not found. Please register first.");
  }

  // 3. Find the user's default project
  const projRes = await fetch(API_BASE_URL + "/api/projects");
  let project = null;
  if (projRes.ok) {
    const projects = await projRes.json();
    project = projects.find((p) => p.owner_id === user.id) || null;
  }

  // If for some reason project doesn't exist, create one
  if (!project) {
    const newProjRes = await fetch(API_BASE_URL + "/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "My Tasks",
        description: "Default project",
        owner_id: user.id,
      }),
    });
    if (newProjRes.ok) {
      project = await newProjRes.json();
    }
  }

  // 4. Persist session in localStorage
  localStorage.setItem(STORAGE_KEYS.currentUser, JSON.stringify(user));
  if (project) {
    localStorage.setItem(STORAGE_KEYS.currentProject, JSON.stringify(project));
  }

  return { user, project };
}

/* ============================================================
   LOGOUT USER
   ============================================================ */
function logoutUser() {
  localStorage.removeItem(STORAGE_KEYS.currentUser);
  localStorage.removeItem(STORAGE_KEYS.currentProject);
  localStorage.removeItem(STORAGE_KEYS.tasks);
  window.location.href = "signin.html";
}

/* ============================================================
   GUARD — redirect unauthenticated users away from dashboard
   ============================================================ */
function requireAuth() {
  if (!getCurrentUser()) {
    window.location.replace("signin.html");
    return false;
  }
  return true;
}

/** Redirect already-authenticated users away from auth pages. */
function redirectIfAuthenticated() {
  if (getCurrentUser()) {
    window.location.replace("dashboard.html");
  }
}

/* ============================================================
   PAGE: REGISTER FORM
   ============================================================ */
function initRegisterPage() {
  const form = document.getElementById("register-form");
  if (!form) return;

  redirectIfAuthenticated();

  const nameInput     = document.getElementById("reg-name");
  const emailInput    = document.getElementById("reg-email");
  const passwordInput = document.getElementById("reg-password");
  const confirmInput  = document.getElementById("reg-confirm");
  const submitBtn     = document.getElementById("register-btn");

  // Live validation — clear errors on input
  nameInput.addEventListener("input", () => clearFieldError("err-name",     "reg-name"));
  emailInput.addEventListener("input", () => clearFieldError("err-email",   "reg-email"));
  passwordInput.addEventListener("input", () => clearFieldError("err-password", "reg-password"));
  confirmInput.addEventListener("input", () => clearFieldError("err-confirm",   "reg-confirm"));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideAlert("alert-error");
    hideAlert("alert-success");

    const name     = nameInput.value.trim();
    const email    = emailInput.value.trim();
    const password = passwordInput.value;
    const confirm  = confirmInput.value;

    // --- Client-side validation ---
    let valid = true;

    if (!name) {
      setFieldError("err-name", "reg-name", "Full name is required.");
      valid = false;
    }

    if (!email) {
      setFieldError("err-email", "reg-email", "Email is required.");
      valid = false;
    } else if (!isValidEmail(email)) {
      setFieldError("err-email", "reg-email", "Please enter a valid email address.");
      valid = false;
    }

    if (!password) {
      setFieldError("err-password", "reg-password", "Password is required.");
      valid = false;
    } else if (password.length < 4) {
      setFieldError("err-password", "reg-password", "Password must be at least 4 characters.");
      valid = false;
    }

    if (!confirm) {
      setFieldError("err-confirm", "reg-confirm", "Please confirm your password.");
      valid = false;
    } else if (password !== confirm) {
      setFieldError("err-confirm", "reg-confirm", "Passwords do not match.");
      valid = false;
    }

    if (!valid) return;

    // --- Submit ---
    submitBtn.disabled = true;
    submitBtn.textContent = "Registering…";

    try {
      await registerUser(name, email, password);
      showAlert("alert-success", "Account created! Redirecting to sign in…", "alert-success");
      setTimeout(() => {
        window.location.href = "signin.html?registered=1";
      }, 1200);
    } catch (err) {
      showAlert("alert-error", err.message, "alert-error");
      submitBtn.disabled = false;
      submitBtn.textContent = "Register";
    }
  });
}

/* ============================================================
   PAGE: SIGN-IN FORM
   ============================================================ */
function initSignInPage() {
  const form = document.getElementById("signin-form");
  if (!form) return;

  redirectIfAuthenticated();

  // Show success message if redirected from registration
  const params = new URLSearchParams(window.location.search);
  if (params.get("registered") === "1") {
    showAlert("alert-success", "Registration successful! Please sign in.", "alert-success");
  }

  const emailInput    = document.getElementById("signin-email");
  const passwordInput = document.getElementById("signin-password");
  const submitBtn     = document.getElementById("signin-btn");

  emailInput.addEventListener("input",    () => clearFieldError("err-signin-email",    "signin-email"));
  passwordInput.addEventListener("input", () => clearFieldError("err-signin-password", "signin-password"));

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideAlert("alert-error");
    hideAlert("alert-success");

    const email    = emailInput.value.trim();
    const password = passwordInput.value;

    let valid = true;

    if (!email) {
      setFieldError("err-signin-email", "signin-email", "Email is required.");
      valid = false;
    } else if (!isValidEmail(email)) {
      setFieldError("err-signin-email", "signin-email", "Please enter a valid email address.");
      valid = false;
    }

    if (!password) {
      setFieldError("err-signin-password", "signin-password", "Password is required.");
      valid = false;
    }

    if (!valid) return;

    submitBtn.disabled = true;
    submitBtn.textContent = "Signing in…";

    try {
      await loginUser(email, password);
      window.location.href = "dashboard.html";
    } catch (err) {
      showAlert("alert-error", err.message, "alert-error");
      submitBtn.disabled = false;
      submitBtn.textContent = "Sign In";
    }
  });
}

/* ============================================================
   INIT — run the right page handler
   ============================================================ */
(function init() {
  const page = window.location.pathname;

  if (page.includes("register")) {
    initRegisterPage();
  } else if (page.includes("signin")) {
    initSignInPage();
  }
  // Dashboard auth guard is handled inside script.js
})();
