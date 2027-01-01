// Loaded before first paint so the saved theme never flashes.
(() => {
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const apply = () => {
    const choice = localStorage.getItem('theme') || 'system';
    const isDark = choice === 'dark' || (choice === 'system' && dark.matches);
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]').content = isDark ? '#17181c' : '#ffffff';
  };
  dark.addEventListener('change', apply);
  window.theme = {
    get: () => localStorage.getItem('theme') || 'system',
    set(choice) { localStorage.setItem('theme', choice); apply(); },
  };
  apply();
})();
