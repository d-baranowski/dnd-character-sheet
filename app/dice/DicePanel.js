// Side panel with roll buttons for whatever page is open, plus quick dice,
// advantage toggle, sound controls and recent results.
import React from 'react';
import { connect } from 'react-redux';
import {
  ABILITIES,
  SKILLS,
  abilityModifier,
  attacks,
  hitPoints,
  initiativeBonus,
  saveBonus,
  skillBonus
} from './character';
import { formatModifier } from './engine';
import {
  onEvent,
  rollAttack,
  rollCheck,
  rollDeathSave,
  rollDice,
  rollSpellAttack,
  spellcasting,
  spendHitDie,
  hitDicePool,
  getMode,
  setMode,
  onMode,
  takeMode
} from './control';
import { getSoundSettings, setSoundSettings, onSoundSettings } from './sounds';
import { withOpenPages } from '../home-page/desk/Desk';

const OPEN_KEY = 'dnd-dice-panel-open';
const QUICK_DICE = [4, 6, 8, 10, 12, 20, 100];

const short = ability => ability.slice(0, 3).toUpperCase();

const SpeakerIcon = ({ muted }) => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
    {muted ? (
      <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    ) : (
      <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
    )}
  </svg>
);

const D20Icon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d="M12 2l9 5v10l-9 5-9-5V7z M12 2l-4 7h8z M8 9l-5 8 M16 9l5 8 M8 9l4 8 4-8 M3 17h18 M12 17v5" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinejoin="round" />
  </svg>
);

class DicePanel extends React.Component {
  state = {
    open: localStorage.getItem(OPEN_KEY) !== 'false',
    mode: getMode(),
    sound: getSoundSettings(),
    history: [],
    error: '',
    custom: ''
  };

  componentDidMount() {
    this.offEvent = onEvent(event => {
      if (event.type !== 'roll') return;
      this.setState(s => ({ history: [event.result.text, ...s.history].slice(0, 6) }));
    });
    this.offSound = onSoundSettings(sound => this.setState({ sound }));
    this.offMode = onMode(mode => this.setState({ mode }));
  }

  componentWillUnmount() {
    this.offEvent();
    this.offSound();
    this.offMode();
  }

  toggle = () => {
    const open = !this.state.open;
    localStorage.setItem(OPEN_KEY, String(open));
    this.setState({ open });
  };

  // Advantage/disadvantage applies to the next d20 roll only.
  roll = fn => {
    try {
      fn(takeMode());
      this.setState({ error: '' });
    } catch (e) {
      this.setState({ error: e.message });
    }
  };

  rollCustom = event => {
    event.preventDefault();
    if (!this.state.custom.trim()) return;
    this.roll(() => rollDice({ notation: this.state.custom.trim() }));
  };

  renderButton(key, label, value, onClick, extra = '') {
    return (
      <button type="button" key={key} className={`dnd-roll-btn ${extra}`} onClick={onClick} title={`Roll ${label}`}>
        <span className="dnd-roll-name">{label}</span>
        {value !== undefined && <span className="dnd-roll-bonus">{value}</span>}
      </button>
    );
  }

  renderStats() {
    const { sheet } = this.props;
    return (
      <React.Fragment>
        {this.renderAttacks()}
        <h4>Checks</h4>
        <div className="dnd-grid two">
          {this.renderButton('init', 'Initiative', formatModifier(sheet.initiative), () =>
            this.roll(mode => rollCheck({ name: 'initiative', kind: 'initiative', mode }))
          )}
          {this.renderButton('death', 'Death save', 'd20', () => this.roll(() => rollDeathSave()), sheet.hp.current === 0 && sheet.hp.max > 0 ? 'urgent' : '')}
        </div>
        <h4>Saving throws</h4>
        <div className="dnd-grid three">
          {ABILITIES.map(a =>
            this.renderButton(`save-${a}`, short(a), formatModifier(sheet.saves[a]), () =>
              this.roll(mode => rollCheck({ name: a, kind: 'save', mode }))
            )
          )}
        </div>
        <h4>Ability checks</h4>
        <div className="dnd-grid three">
          {ABILITIES.map(a =>
            this.renderButton(`ability-${a}`, short(a), formatModifier(sheet.abilities[a]), () =>
              this.roll(mode => rollCheck({ name: a, kind: 'ability', mode }))
            )
          )}
        </div>
        <h4>Skills</h4>
        <div className="dnd-grid two">
          {SKILLS.map(([name]) =>
            this.renderButton(`skill-${name}`, name, formatModifier(sheet.skills[name]), () =>
              this.roll(mode => rollCheck({ name, kind: 'skill', mode }))
            )
          )}
        </div>
        <h4>Rest</h4>
        <div className="dnd-grid one">
          {Object.keys(sheet.hitDice).map(die =>
            this.renderButton(`hd-${die}`, `Spend ${die} hit die`, `${sheet.hitDice[die]} left`, () =>
              this.roll(() => spendHitDie({ die }))
            , sheet.hitDice[die] > 0 ? '' : 'disabled')
          )}
        </div>
      </React.Fragment>
    );
  }

  renderAttacks() {
    const { sheet } = this.props;
    if (!sheet.attacks.length) return null;
    return (
      <React.Fragment>
        <h4>Attacks</h4>
        <div className="dnd-grid one">
          {sheet.attacks.map(a =>
            this.renderButton(
              `attack-${a.id}`,
              a.name,
              `${formatModifier(a.toHit)} · ${a.damageDice}${a.damageDice ? formatModifier(a.damageBonus) : ''}`,
              () => this.roll(mode => rollAttack({ name: a.name, mode })),
              'wide'
            )
          )}
        </div>
      </React.Fragment>
    );
  }

  renderSpells() {
    const { sheet } = this.props;
    if (!sheet.casters.length) return null;
    return (
      <React.Fragment>
        <h4>Spellcasting</h4>
        <div className="dnd-grid one">
          {sheet.casters.map(c =>
            this.renderButton(`spell-${c.className}`, `${c.className} spell attack`, `${formatModifier(c.attack)} · DC ${c.saveDc}`, () =>
              this.roll(mode => rollSpellAttack({ className: c.className, mode }))
            , 'wide')
          )}
        </div>
      </React.Fragment>
    );
  }

  // Sections for every page open on the desk.
  renderPage() {
    const pages = this.props.openPages || ['/'];
    const stats = pages.indexOf('/') !== -1;
    return (
      <React.Fragment>
        {stats && this.renderStats()}
        {!stats && pages.indexOf('/equipment') !== -1 && this.renderAttacks()}
        {pages.some(p => p.indexOf('/spells-of-') === 0) && this.renderSpells()}
      </React.Fragment>
    );
  }

  render() {
    const { open, mode, sound, history, error, custom } = this.state;
    if (!open) {
      return (
        <button
          type="button"
          className="dnd-corner-btn dnd-panel-tab"
          onClick={this.toggle}
          data-tip="Dice roller: roll checks, saves, attacks and any dice"
        >
          <D20Icon />
        </button>
      );
    }
    return (
      <div className="dnd-panel">
        <div className="dnd-panel-head">
          <D20Icon />
          <span className="dnd-panel-title">Dice</span>
          <button type="button" className="dnd-icon-btn" onClick={() => setSoundSettings({ muted: !sound.muted })} data-tip={sound.muted ? 'Unmute dice sounds' : 'Mute dice sounds'}>
            <SpeakerIcon muted={sound.muted} />
          </button>
          <input
            className="dnd-volume"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={sound.muted ? 0 : sound.volume}
            onChange={e => setSoundSettings({ volume: parseFloat(e.target.value), muted: parseFloat(e.target.value) === 0 })}
            title="Dice sound volume"
          />
          <button type="button" className="dnd-icon-btn" onClick={this.toggle} data-tip="Hide the dice panel">
            ×
          </button>
        </div>
        <div className="dnd-mode">
          {['disadvantage', 'normal', 'advantage'].map(m => (
            <button
              type="button"
              key={m}
              className={mode === m ? `on ${m}` : m}
              onClick={() => setMode(m)}
              data-tip={
                m === 'normal'
                  ? 'Roll one d20'
                  : m === 'advantage'
                    ? 'Next roll: two d20s, keep the higher (or Shift+click)'
                    : 'Next roll: two d20s, keep the lower (or Option+click)'
              }
            >
              {m === 'normal' ? 'Normal' : m === 'advantage' ? 'Adv.' : 'Disadv.'}
            </button>
          ))}
        </div>
        <div className="dnd-panel-body">
          {this.renderPage()}
          <h4>Dice</h4>
          <div className="dnd-grid four">
            {QUICK_DICE.map(sides =>
              this.renderButton(`d${sides}`, `d${sides}`, undefined, () => this.roll(() => rollDice({ notation: `1d${sides}` })), 'die')
            )}
          </div>
          <form className="dnd-custom" onSubmit={this.rollCustom}>
            <input
              type="text"
              placeholder="e.g. 2d6+3"
              value={custom}
              onChange={e => this.setState({ custom: e.target.value })}
            />
            <button type="submit">Roll</button>
          </form>
          {error && <div className="dnd-error">{error}</div>}
          {history.length > 0 && (
            <React.Fragment>
              <h4>Recent</h4>
              <ul className="dnd-history">
                {history.map((text, i) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <li key={i}>{text}</li>
                ))}
              </ul>
            </React.Fragment>
          )}
        </div>
      </div>
    );
  }
}

const mapStateToProps = state => ({
  sheet: {
    hp: hitPoints(state),
    initiative: initiativeBonus(state),
    abilities: ABILITIES.reduce((o, a) => ({ ...o, [a]: abilityModifier(state, a) }), {}),
    saves: ABILITIES.reduce((o, a) => ({ ...o, [a]: saveBonus(state, a) }), {}),
    skills: SKILLS.reduce((o, [n, a]) => ({ ...o, [n]: skillBonus(state, n, a) }), {}),
    attacks: attacks(state),
    casters: spellcasting(state),
    hitDice: hitDicePool(state)
  }
});

export default withOpenPages(connect(mapStateToProps)(DicePanel));
