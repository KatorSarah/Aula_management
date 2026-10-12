import { create } from 'zustand';
import { classroomService } from '../services/classroom.js';

export const useSettingsStore = create((set) => ({
  theme: 'dark',
  loaded: false,
  error: '',
  loadTheme: async () => {
    try {
      const savedTheme = await classroomService.getSetting('theme');
      const theme = savedTheme === 'light' ? 'light' : 'dark';
      if (savedTheme !== theme) await classroomService.setSetting('theme', theme);
      set({ theme, loaded: true, error: '' });
    } catch (error) {
      set({ loaded: true, error: error.message || 'Unable to load appearance settings.' });
    }
  },
  setTheme: async (theme) => {
    if (!['dark', 'light'].includes(theme)) throw new TypeError('Theme must be dark or light.');
    await classroomService.setSetting('theme', theme);
    set({ theme, loaded: true, error: '' });
  }
}));
