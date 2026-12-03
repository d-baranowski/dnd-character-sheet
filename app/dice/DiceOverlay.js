import React from 'react';
import ReactDOM from 'react-dom';
import sideEffectsMiddleware from '../state/middleware/sideEffectsMiddleware';
import DiceScene from './scene';
import { onEvent, install, afterReveal } from './control';
import { installSheetRolls } from './sheetRolls';
import { copyValue } from './editMode';
import { hitPoints } from './character';
import * as sfx from './sounds';
import { formatModifier } from './engine';
import './dice.global.scss';

const sleep = ms => new Promise(r => setTimeout(r, ms));

const sparks = (count, spread) =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const dist = spread * (0.55 + Math.random() * 0.6);
    return {
      key: i,
      style: {
        '--dx': `${Math.cos(angle) * dist}px`,
        '--dy': `${Math.sin(angle) * dist}px`,
        '--delay': `${Math.random() * 0.15}s`,
        '--size': `${4 + Math.random() * 7}px`
      }
    };
  });

export default class DiceOverlay extends React.Component {
  state = {
    active: false,
    result: null,
    shownTotal: 0,
    phase: 'idle', // idle | rolling | result | leaving
    hits: [], // floating damage / heal numbers
    flash: null, // 'hurt' | 'heal' | 'down'
    flashKey: 0,
    lowHp: false,
    down: false
  };

  queue = [];

  busy = false;

  canvas = React.createRef();

  componentDidMount() {
    install();
    this.uninstallSheetRolls = installSheetRolls();
    this.unsubscribeEvents = onEvent(this.onControlEvent);

    // React to HP changes from anywhere (heart buttons, drawer, CLI, MCP),
    // but not from loading a character file.
    this.ignoreHpUntil = performance.now() + 1500;
    sideEffectsMiddleware.registerSideEffect('LOAD_CHARACTER', () => {
      this.ignoreHpUntil = performance.now() + 800;
    });
    this.prevHp = null;
    this.unsubscribeStore = document.store.subscribe(this.onStoreChange);
    this.onStoreChange();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
  }

  componentWillUnmount() {
    if (this.unsubscribeEvents) this.unsubscribeEvents();
    if (this.uninstallSheetRolls) this.uninstallSheetRolls();
    if (this.unsubscribeStore) this.unsubscribeStore();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    if (this.scene) this.scene.stop();
  }

  onResize = () => {
    if (this.scene) this.scene.resize();
  };

  onKeyDown = event => {
    if (event.key === 'Escape' && this.state.active) this.dismiss();
  };

  onControlEvent = event => {
    if (event.type === 'roll') {
      this.queue.push(event.result);
      this.pump();
    } else if (event.type === 'damage-source') {
      this.pendingDamageType = event.damageType;
    }
  };

  onStoreChange = () => {
    const hp = hitPoints(document.store.getState());
    const prev = this.prevHp;
    this.prevHp = hp;
    const lowHp = hp.max > 0 && hp.current > 0 && hp.current <= hp.max / 4;
    const down = hp.max > 0 && hp.current === 0;
    if (lowHp !== this.state.lowHp || down !== this.state.down) this.setState({ lowHp, down });
    if (!prev || performance.now() < this.ignoreHpUntil || hp.max === 0) return;
    const delta = hp.current - prev.current;
    if (delta < 0) this.showHurt(-delta, hp);
    else if (delta > 0) this.showHeal(delta);
  };

  addFloater(text, kind) {
    const id = `${Date.now()}-${Math.random()}`;
    this.setState(s => ({
      hits: [...s.hits, { id, text, kind, x: 42 + Math.random() * 16 }]
    }));
    setTimeout(() => {
      this.setState(s => ({ hits: s.hits.filter(h => h.id !== id) }));
    }, 1900);
  }

  showHurt(amount, hp) {
    const severity = Math.min(1, amount / Math.max(1, hp.max * 0.4));
    sfx.hurt(severity);
    // Shake the sheet drawing itself; transforming #root would re-anchor the
    // app's fixed-position layout and throw the sheet off screen.
    const root = document.querySelector('#root svg');
    if (root) {
      root.style.setProperty('--shake', `${4 + severity * 16}px`);
      root.classList.remove('dnd-shake');
      // eslint-disable-next-line no-unused-expressions
      root.offsetWidth; // restart the animation
      root.classList.add('dnd-shake');
      setTimeout(() => root.classList.remove('dnd-shake'), 650);
    }
    const type = this.pendingDamageType ? ` ${this.pendingDamageType}` : '';
    this.pendingDamageType = '';
    this.addFloater(`-${amount}${type}`, 'hurt');
    const downNow = hp.current === 0;
    this.setState(s => ({ flash: downNow ? 'down' : 'hurt', flashKey: s.flashKey + 1, hurtSeverity: severity }));
    if (downNow) setTimeout(() => sfx.heartbeat(3), 450);
  }

  showHeal(amount) {
    sfx.heal();
    this.addFloater(`+${amount}`, 'heal');
    this.setState(s => ({ flash: 'heal', flashKey: s.flashKey + 1 }));
  }

  async pump() {
    if (this.busy) return;
    this.busy = true;
    while (this.queue.length) {
      const result = this.queue.shift();
      // eslint-disable-next-line no-await-in-loop
      await this.play(result, this.queue.length > 0);
    }
    this.busy = false;
  }

  async play(result, hurry) {
    if (!this.scene && this.canvas.current) {
      this.scene = new DiceScene(this.canvas.current);
      // For automated checks over the debug port.
      window.dndDiceScene = this.scene;
    }
    clearTimeout(this.hideTimer);
    this.setState({
      active: true,
      phase: 'rolling',
      result,
      shownTotal: 0,
      sparkList: result.crit || result.fumble ? sparks(result.crit ? 36 : 18, result.crit ? 260 : 160) : []
    });
    sfx.shake(result.dice.length);
    await sleep(180);
    if (this.scene) await this.scene.throw(result.dice);
    else await sleep(1200);

    this.setState({ phase: 'result' });
    if (result.crit) sfx.critical();
    else if (result.fumble) sfx.fumble();
    else sfx.reveal();
    await this.countUp(result.total);
    const then = afterReveal.get(result);
    if (then) then();

    const hold = hurry ? 1600 : result.crit || result.fumble ? 6500 : 4500;
    await new Promise(resolve => {
      this.resolveHold = resolve;
      this.hideTimer = setTimeout(resolve, hold);
    });
    if (!this.queue.length) await this.leave();
  }

  countUp(total) {
    return new Promise(resolve => {
      const start = performance.now();
      const from = Math.max(0, total - 12);
      const step = () => {
        const u = Math.min(1, (performance.now() - start) / 420);
        this.setState({ shownTotal: Math.round(from + (total - from) * u) });
        if (u < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  async leave() {
    this.setState({ phase: 'leaving' });
    await sleep(380);
    if (this.scene) this.scene.stop();
    this.setState({ active: false, phase: 'idle', result: null });
  }

  dismiss = () => {
    clearTimeout(this.hideTimer);
    if (this.resolveHold) this.resolveHold();
  };

  renderCard() {
    const { result, phase, shownTotal } = this.state;
    if (!result || (phase !== 'result' && phase !== 'leaving')) return null;
    const isD20 = result.natural !== null && result.natural !== undefined;
    const cls = ['dnd-card', result.crit ? 'crit' : '', result.fumble ? 'fumble' : '', phase === 'leaving' ? 'leaving' : '']
      .filter(Boolean)
      .join(' ');
    const kept = result.dice.filter(d => d.group === 'd20');
    return (
      <div className={cls} onClick={this.dismiss} role="presentation">
        {result.crit && <div className="dnd-rays" />}
        {(result.crit || result.fumble) && (
          <div className="dnd-sparks">
            {(this.state.sparkList || []).map(s => (
              <i key={s.key} style={s.style} />
            ))}
          </div>
        )}
        <div className="dnd-card-label">
          {result.label}
          {result.mode && result.mode !== 'normal' && (
            <span className={`dnd-badge ${result.mode}`}>{result.mode === 'advantage' ? 'ADV' : 'DIS'}</span>
          )}
        </div>
        {result.crit && <div className="dnd-banner">Critical!</div>}
        {result.fumble && <div className="dnd-banner">Fumble</div>}
        <div className="dnd-total">{shownTotal}</div>
        {result.kind === 'attack' && <div className="dnd-caption">to hit</div>}
        <div className="dnd-breakdown">
          {isD20 && kept.length > 0
            ? `d20 ${kept.map(d => (d.kept === false ? `(${d.value})` : d.value)).join(' / ')}`
            : result.dice.map(d => d.value).join(' + ')}
          {isD20 && result.bonus !== undefined ? ` ${formatModifier(result.bonus)}` : ''}
          {!isD20 && result.modifier ? ` ${formatModifier(result.modifier)}` : ''}
        </div>
        <button
          type="button"
          className="dnd-card-copy"
          data-tip="Copy this roll"
          onClick={event => {
            event.stopPropagation();
            copyValue(result.text);
          }}
        >
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <rect x="8" y="8" width="12" height="13" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M16 8V4.5A1.5 1.5 0 0 0 14.5 3h-9A1.5 1.5 0 0 0 4 4.5v11A1.5 1.5 0 0 0 5.5 17H8" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>
        {result.damage && !result.fumble && (
          <div className="dnd-damage">
            <span className="dnd-damage-total">{result.damage.total}</span>
            <span className="dnd-damage-type">{result.damage.type || 'damage'}</span>
            <div className="dnd-damage-detail">
              {result.damage.notation}: {result.damage.rolls.join(' + ')}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Rendered into <body>, outside #root: #root is shaken with a CSS transform
  // when taking damage, which would otherwise make this fixed overlay
  // position itself relative to #root.
  render() {
    return ReactDOM.createPortal(this.renderOverlay(), document.body);
  }

  renderOverlay() {
    const { active, phase, hits, flash, flashKey, lowHp, down, hurtSeverity } = this.state;
    return (
      <div className="dnd-overlay-root">
        <div className={`dnd-backdrop ${active && phase !== 'leaving' ? 'on' : ''}`} onClick={this.dismiss} role="presentation" />
        <canvas ref={this.canvas} className={`dnd-dice-canvas ${active ? 'on' : ''} ${phase === 'leaving' ? 'leaving' : ''}`} />
        {this.renderCard()}
        {flash && (
          <div
            key={flashKey}
            className={`dnd-flash ${flash}`}
            style={{ '--severity': hurtSeverity || 0.5 }}
            onAnimationEnd={() => this.setState({ flash: null })}
          />
        )}
        {lowHp && <div className="dnd-low-hp" />}
        {down && (
          <div className="dnd-down">
            <span>Unconscious</span>
            <small>Death saving throws!</small>
          </div>
        )}
        {hits.map(h => (
          <div key={h.id} className={`dnd-floater ${h.kind}`} style={{ left: `${h.x}%` }}>
            {h.text}
          </div>
        ))}
      </div>
    );
  }
}
