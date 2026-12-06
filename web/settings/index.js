// Settings: the dialog behind File > Settings, and the theme it sets on <html>.
import { createSettingsApi } from './api.js';
import { applyTheme } from './theme.js';
import { askAppearance } from './dialog.js';

export function createSettings({ api = createSettingsApi() } = {}) {
  let appearance = 'system';
  return {
    // Reads the stored setting and applies it; a server that does not answer leaves System.
    async apply() {
      try { appearance = (await api.read()).appearance; } catch { appearance = 'system'; }
      applyTheme(appearance);
    },
    // Opens the dialog; a pick applies at once and is saved.
    open: () => askAppearance({
      current: () => appearance,
      choose: async (value) => {
        appearance = value;
        applyTheme(value);
        try { await api.write({ appearance: value }); } catch { /* applied for this session; the next launch reads the old value */ }
      },
    }),
  };
}
export { applyTheme };
