import { useState } from 'react';
import { PageHeading } from '../../App.jsx';
import { useSettingsStore } from '../../store/settingsStore.js';

export default function OptionsPage() {
  const theme = useSettingsStore((state) => state.theme);
  const setTheme = useSettingsStore((state) => state.setTheme);
  const [error, setError] = useState('');

  async function changeTheme(value) {
    setError('');
    try {
      await setTheme(value);
    } catch (saveError) {
      setError(saveError.message || 'Could not save appearance settings.');
    }
  }

  return (
    <>
      <PageHeading title="Options" subtitle="Adjust how Aula Management looks and behaves." />
      {error && <div className="message error global-error" role="alert">{error}</div>}
      <section className="panel options-panel">
        <div className="options-copy"><span className="options-symbol">◐</span><div><h2>Appearance</h2><p>Choose a theme for the classroom desktop. Your preference is saved locally.</p></div></div>
        <div className="theme-options" role="group" aria-label="Color theme">
          <button type="button" className={`theme-choice${theme === 'dark' ? ' selected' : ''}`} aria-pressed={theme === 'dark'} onClick={() => changeTheme('dark')}>
            <span className="theme-preview preview-dark"><i /><i /><i /></span><span><b>Dark</b><small>Easy on the eyes</small></span><span className="theme-radio" />
          </button>
          <button type="button" className={`theme-choice${theme === 'light' ? ' selected' : ''}`} aria-pressed={theme === 'light'} onClick={() => changeTheme('light')}>
            <span className="theme-preview preview-light"><i /><i /><i /></span><span><b>Light</b><small>Bright and clear</small></span><span className="theme-radio" />
          </button>
        </div>
        <div className="options-footnote"><span className="offline-dot" /> Settings are stored on this device only.</div>
      </section>
    </>
  );
}
