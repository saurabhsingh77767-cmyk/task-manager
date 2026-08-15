/**
 * config.js — Central configuration for the Task Manager frontend.
 * Loaded first on every page before auth.js and script.js.
 *
 * Since the backend now serves the frontend at its own root (/),
 * all API calls go to the same origin under /api.
 */

"use strict";

const APP_CONFIG = {
  // Same origin as the page — backend serves both frontend and API.
  // API endpoints: /api/users, /api/tasks, /api/projects
  API_BASE_URL: window.location.origin,
};
