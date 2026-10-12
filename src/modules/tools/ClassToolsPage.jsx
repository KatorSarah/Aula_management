import { useEffect, useState } from 'react';
import { PageHeading } from '../../App.jsx';
import { classroomService } from '../../services/classroom.js';
import { useClassroomStore } from '../../store/classroomStore.js';

function formatTime(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function ClassToolsPage() {
  const students = useClassroomStore((state) => state.students);
  const [duration, setDuration] = useState(5);
  const [remaining, setRemaining] = useState(300);
  const [running, setRunning] = useState(false);
  const [chosen, setChosen] = useState(null);
  const [spinning, setSpinning] = useState(false);
  const [options, setOptions] = useState([]);
  const [optionInput, setOptionInput] = useState('');
  const [rouletteResult, setRouletteResult] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    classroomService.listRouletteOptions()
      .then(setOptions)
      .catch((loadError) => setError(loadError.message || 'Could not load roulette options.'));
  }, []);

  useEffect(() => {
    if (!running) return undefined;
    const interval = window.setInterval(() => setRemaining((current) => {
      if (current <= 1) {
        setRunning(false);
        return 0;
      }
      return current - 1;
    }), 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  function startTimer() {
    if (remaining <= 0) setRemaining(Math.max(1, Number(duration) || 1) * 60);
    setRunning(true);
  }

  function resetTimer() {
    setRunning(false);
    setRemaining(Math.max(1, Number(duration) || 1) * 60);
  }

  function selectStudent() {
    if (!students.length || spinning) return;
    setSpinning(true);
    setChosen(null);
    window.setTimeout(() => {
      setChosen(students[Math.floor(Math.random() * students.length)]);
      setSpinning(false);
    }, 850);
  }

  async function addOption(event) {
    event.preventDefault();
    setError('');
    try {
      const option = await classroomService.addRouletteOption(optionInput);
      setOptions((current) => [...current, option]);
      setOptionInput('');
    } catch (saveError) {
      setError(saveError.message || 'Could not add option.');
    }
  }

  async function removeOption(option) {
    try {
      await classroomService.removeRouletteOption(option.id);
      setOptions((current) => current.filter((item) => item.id !== option.id));
      if (rouletteResult === option.value) setRouletteResult('');
    } catch (removeError) {
      setError(removeError.message || 'Could not remove option.');
    }
  }

  function spinRoulette() {
    if (!options.length || spinning) return;
    setSpinning(true);
    setRouletteResult('');
    window.setTimeout(() => {
      setRouletteResult(options[Math.floor(Math.random() * options.length)].value);
      setSpinning(false);
    }, 850);
  }

  return (
    <>
      <PageHeading title="Class Tools" subtitle="Quick activities to keep your class moving." />
      {error && <div className="message error global-error" role="alert">{error}</div>}
      <div className="tools-grid">
        <section className="panel tool-card timer-card">
          <div className="tool-kicker">01 · COUNTDOWN</div><h2>Class timer</h2><p>Set a duration and keep an eye on the time.</p>
          <div className={`timer-display${remaining <= 30 ? ' timer-warning' : ''}`}>{formatTime(remaining)}</div>
          <div className="timer-config"><label htmlFor="timer-duration">Minutes</label><input id="timer-duration" type="number" min="1" max="180" value={duration} onChange={(event) => {
            setDuration(event.target.value);
            if (!running) setRemaining(Math.max(1, Number(event.target.value) || 1) * 60);
          }} /></div>
          <div className="tool-buttons"><button className="button primary" onClick={startTimer} disabled={running}>{remaining ? 'Start' : 'Start again'}</button><button className="button secondary" onClick={() => setRunning(false)} disabled={!running}>Pause</button><button className="button secondary" onClick={resetTimer}>Reset</button></div>
        </section>

        <section className="panel tool-card picker-card">
          <div className="tool-kicker">02 · PARTICIPATION</div><h2>Random student</h2><p>Pick a student from your classroom roster.</p>
          <div className={`picker-result${spinning ? ' is-spinning' : ''}`}>{spinning ? 'Choosing…' : chosen?.name || 'Ready when you are'}</div>
          <button className="button primary full-button" onClick={selectStudent} disabled={!students.length || spinning}>{spinning ? 'Picking…' : 'Pick a student'} <span>⤨</span></button>
          {!students.length && <p className="tool-note">Add students to the roster to use the picker.</p>}
        </section>

        <section className="panel tool-card roulette-card">
          <div className="tool-kicker">03 · CLASS DECISIONS</div><h2>Custom roulette</h2><p>Add choices, then spin to select one at random.</p>
          <div className={`roulette-result${spinning ? ' is-spinning' : ''}`}>{spinning ? 'Spinning…' : rouletteResult || 'Add options to begin'}</div>
          <div className="roulette-options">{options.map((option) => <span className="member-chip" key={option.id}>{option.value}<button aria-label={`Remove ${option.value}`} onClick={() => removeOption(option)}>×</button></span>)}</div>
          <form className="inline-form roulette-form" onSubmit={addOption}>
            <input className="text-input" aria-label="Roulette option" maxLength="100" placeholder="Add an option" value={optionInput} onChange={(event) => setOptionInput(event.target.value)} />
            <button className="button secondary" type="submit" disabled={!optionInput.trim()}>Add</button>
          </form>
          <button className="button primary full-button" onClick={spinRoulette} disabled={!options.length || spinning}>Spin roulette <span>⤨</span></button>
        </section>
      </div>
    </>
  );
}
