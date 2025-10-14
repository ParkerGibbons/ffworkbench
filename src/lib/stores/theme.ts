import { writable } from 'svelte/store';

export type Theme = 'light' | 'dark';

// Default to dark as requested
export const theme = writable<Theme>('dark');

// Initialize theme from localStorage or system preference
if (typeof window !== 'undefined') {
  const savedTheme = localStorage.getItem('ffworkbench-theme') as Theme | null;
  if (savedTheme === 'light' || savedTheme === 'dark') {
    theme.set(savedTheme);
  } else {
    // Default to dark; do not override with system preference
    theme.set('dark');
  }
}

// Subscribe to theme changes and save to localStorage
theme.subscribe(currentTheme => {
  if (typeof window !== 'undefined') {
    localStorage.setItem('ffworkbench-theme', currentTheme);

    // Apply theme to document
    document.documentElement.setAttribute('data-theme', currentTheme);
  }
});

// Toggle theme function
export function toggleTheme() {
  theme.update(current => current === 'light' ? 'dark' : 'light');
}

// Get current theme value
export function getCurrentTheme(): Theme {
  let current: Theme = 'light';
  theme.subscribe(t => current = t)();
  return current;
}
