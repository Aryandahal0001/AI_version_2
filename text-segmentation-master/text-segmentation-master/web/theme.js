const themeKey = "scriptly-theme";
const root = document.documentElement;
const themeButtons = document.querySelectorAll("[data-theme-toggle]");

function readSavedTheme() {
  try {
    return localStorage.getItem(themeKey);
  } catch (error) {
    console.warn("Theme preference could not be read from local storage.", error);
    return null;
  }
}

function saveTheme(theme) {
  try {
    localStorage.setItem(themeKey, theme);
  } catch (error) {
    console.warn("Theme preference could not be saved to local storage.", error);
  }
}

function applyTheme(theme) {
  const isDark = theme === "dark";
  root.dataset.theme = isDark ? "dark" : "light";
  root.style.colorScheme = isDark ? "dark" : "light";
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.content = isDark ? "#111a15" : "#f6f5f2";

  for (const button of themeButtons) {
    button.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
    button.setAttribute("aria-pressed", String(isDark));
    button.querySelector(".theme-icon").textContent = isDark ? "☀" : "☾";
    button.querySelector(".theme-label").textContent = isDark ? "Light mode" : "Dark mode";
  }
}

const savedTheme = readSavedTheme();
const preferredTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
applyTheme(savedTheme === "dark" || savedTheme === "light" ? savedTheme : preferredTheme);

for (const button of themeButtons) {
  button.addEventListener("click", () => {
    const nextTheme = root.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(nextTheme);
    saveTheme(nextTheme);
  });
}
