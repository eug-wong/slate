export type ThemeChoice = "paper" | "night" | "system";

const KEY = "slate.theme";
const mq = window.matchMedia("(prefers-color-scheme: dark)");

let choice: ThemeChoice = (localStorage.getItem(KEY) as ThemeChoice) || "system";

function effective(): "paper" | "night" {
  return choice === "system" ? (mq.matches ? "night" : "paper") : choice;
}

function apply() {
  document.documentElement.setAttribute("data-theme", effective());
}

export function initTheme() {
  apply();
  mq.addEventListener("change", () => {
    if (choice === "system") apply();
  });
}

export function setTheme(next: ThemeChoice) {
  choice = next;
  localStorage.setItem(KEY, next);
  apply();
}

/** Toggle between light and dark, leaving "system" mode behind. */
export function toggleTheme() {
  setTheme(effective() === "night" ? "paper" : "night");
}

export function isDark(): boolean {
  return effective() === "night";
}
