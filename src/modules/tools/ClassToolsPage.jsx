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
      .catch((loadError) => setError(loadError.message || 'No se pudieron cargar las opciones de la ruleta.'));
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
      setError(saveError.message || 'No se pudo agregar la opción.');
    }
  }

  async function removeOption(option) {
    try {
      await classroomService.removeRouletteOption(option.id);
      setOptions((current) => current.filter((item) => item.id !== option.id));
      if (rouletteResult === option.value) setRouletteResult('');
    } catch (removeError) {
      setError(removeError.message || 'No se pudo eliminar la opción.');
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
      <PageHeading title="Herramientas" subtitle="Actividades breves para dinamizar la clase." />
      {error && <div className="message error global-error" role="alert">{error}</div>}
      <div className="tools-grid">
        <section className="panel tool-card timer-card">
          <div className="tool-kicker">01 · TEMPORIZADOR</div><h2>Temporizador</h2><p>Configura la duración y lleva el tiempo de la actividad.</p>
          <div className={`timer-display${remaining <= 30 ? ' timer-warning' : ''}`}>{formatTime(remaining)}</div>
          <div className="timer-config"><label htmlFor="timer-duration">Minutos</label><input id="timer-duration" type="number" min="1" max="180" value={duration} onChange={(event) => {
            setDuration(event.target.value);
            if (!running) setRemaining(Math.max(1, Number(event.target.value) || 1) * 60);
          }} /></div>
          <div className="tool-buttons"><button className="button primary" onClick={startTimer} disabled={running}>{remaining ? 'Iniciar' : 'Iniciar de nuevo'}</button><button className="button secondary" onClick={() => setRunning(false)} disabled={!running}>Pausar</button><button className="button secondary" onClick={resetTimer}>Reiniciar</button></div>
        </section>

        <section className="panel tool-card picker-card">
          <div className="tool-kicker">02 · PARTICIPACIÓN</div><h2>Estudiante al azar</h2><p>Elige al azar un estudiante de la lista de tu curso.</p>
          <div className={`picker-result${spinning ? ' is-spinning' : ''}`}>{spinning ? 'Eligiendo…' : chosen?.name || 'Cuando quieras'}</div>
          <button className="button primary full-button" onClick={selectStudent} disabled={!students.length || spinning}>{spinning ? 'Eligiendo…' : 'Elegir estudiante'} <span>⤨</span></button>
          {!students.length && <p className="tool-note">Agrega estudiantes para usar el selector.</p>}
        </section>

        <section className="panel tool-card roulette-card">
          <div className="tool-kicker">03 · DECISIONES DE CLASE</div><h2>Ruleta personalizada</h2><p>Agrega opciones y gira la ruleta para elegir una al azar.</p>
          <div className={`roulette-result${spinning ? ' is-spinning' : ''}`}>{spinning ? 'Girando…' : rouletteResult || 'Agrega opciones para comenzar'}</div>
          <div className="roulette-options">{options.map((option) => <span className="member-chip" key={option.id}>{option.value}<button aria-label={`Remove ${option.value}`} onClick={() => removeOption(option)}>×</button></span>)}</div>
          <form className="inline-form roulette-form" onSubmit={addOption}>
            <input className="text-input" aria-label="Opción de la ruleta" maxLength="100" placeholder="Agregar una opción" value={optionInput} onChange={(event) => setOptionInput(event.target.value)} />
            <button className="button secondary" type="submit" disabled={!optionInput.trim()}>Agregar</button>
          </form>
          <button className="button primary full-button" onClick={spinRoulette} disabled={!options.length || spinning}>Girar ruleta <span>⤨</span></button>
        </section>
      </div>
    </>
  );
}
