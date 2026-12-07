// Settings: the dialog behind File > Settings, and the theme it sets on <html>.
import { createSettingsApi } from './api.js';
import { applyTheme } from './theme.js';
import { askAppearance } from './dialog.js';

export function createSettings({ api = createSettingsApi() } = {}) {
  let appearance = 'system';
  let layersDock = 'left';
  // The server keeps every setting in one file, so each write sends them all.
  const save = async () => {
    try { await api.write({ appearance, layersDock }); } catch { /* applied for this session; the next launch reads the old value */ }
  };
  return {
    // Reads the stored settings and applies the theme; a server that does not answer leaves System and the left dock.
    async apply() {
      try {
        const stored = await api.read();
        appearance = stored.appearance;
        layersDock = stored.layersDock === 'right' ? 'right' : 'left';
      } catch { appearance = 'system'; layersDock = 'left'; }
      applyTheme(appearance);
    },
    // Where the Layers box is docked in Screens; kept without a dialog option.
    layersDock: { get: () => layersDock, set: (side) => { layersDock = side; return save(); } },
    // Opens the dialog; a pick applies at once and is saved.
    open: () => askAppearance({
      current: () => appearance,
      choose: async (value) => {
        appearance = value;
        applyTheme(value);
        await save();
      },
    }),
  };
}
export { applyTheme };
