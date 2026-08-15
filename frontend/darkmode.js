/**
 * darkmode.js — Self-contained dark mode toggle.
 * Loaded on every page. No dependencies.
 */
(function () {
  // Apply saved theme immediately (also done inline in <head>, this is a safety net)
  var saved = localStorage.getItem("theme");
  if (saved === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  }

  function initToggle() {
    var btn = document.getElementById("dark-toggle-btn");
    if (!btn) return;

    // Set correct icon
    btn.textContent =
      document.documentElement.getAttribute("data-theme") === "dark" ? "☀️" : "🌙";

    btn.addEventListener("click", function () {
      var isDark = document.documentElement.getAttribute("data-theme") === "dark";
      if (isDark) {
        document.documentElement.removeAttribute("data-theme");
        localStorage.setItem("theme", "light");
        btn.textContent = "🌙";
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
        localStorage.setItem("theme", "dark");
        btn.textContent = "☀️";
      }
    });
  }

  // Run after DOM is ready
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initToggle);
  } else {
    initToggle();
  }
})();
