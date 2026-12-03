// Play / Edit / Copy switch at the top of the window. Cmd/Ctrl+E toggles
// play and edit.
import React from 'react';
import { getSheetMode, setSheetMode, onEditing, onEditBlocked, onCopied } from './editMode';

const MouseIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <path d="M6 3l12 9-5.2 1.1 3 6.2-2.5 1.2-3-6.3L6 18z" fill="currentColor" />
  </svg>
);

const PencilIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <path d="M4 20l1-5L15.5 4.5a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L9 19z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    <path d="M13.5 6.5l4 4" stroke="currentColor" strokeWidth="2" />
  </svg>
);

const CopyIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
    <rect x="8" y="8" width="12" height="13" rx="1.5" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M16 8V4.5A1.5 1.5 0 0 0 14.5 3h-9A1.5 1.5 0 0 0 4 4.5v11A1.5 1.5 0 0 0 5.5 17H8" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);

const MODES = [
  { id: 'play', label: 'Play', icon: MouseIcon, tip: 'Play: click skills, saves and attacks to roll them (Cmd+E switches to Edit)' },
  { id: 'edit', label: 'Edit', icon: PencilIcon, tip: 'Edit: click any field to change it (Cmd+E switches to Play)' },
  { id: 'copy', label: 'Copy', icon: CopyIcon, tip: 'Copy: click a value or text box to copy it, e.g. "Persuasion +7"' }
];

const Chevron = ({ up }) => (
  <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true">
    <path d={up ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const COLLAPSED_KEY = 'dnd-mode-toggle-collapsed';

export default class ModeToggle extends React.Component {
  state = {
    mode: getSheetMode(),
    message: '',
    messageKey: 0,
    collapsed: localStorage.getItem(COLLAPSED_KEY) === 'true'
  };

  setCollapsed = collapsed => {
    localStorage.setItem(COLLAPSED_KEY, String(collapsed));
    this.setState({ collapsed });
  };

  componentDidMount() {
    this.off = onEditing((editing, mode) => this.setState({ mode }));
    // Something tried to open an editor outside edit mode: point at the pencil.
    onEditBlocked(() => this.flash('Switch to Edit to change this'));
    onCopied(value => this.flash(`Copied "${value.length > 40 ? `${value.slice(0, 40)}…` : value}"`));
    window.addEventListener('keydown', this.onKey);
  }

  componentWillUnmount() {
    this.off();
    window.removeEventListener('keydown', this.onKey);
  }

  onKey = event => {
    if ((event.metaKey || event.ctrlKey) && (event.key === 'e' || event.key === 'E') && !event.shiftKey) {
      event.preventDefault();
      setSheetMode(getSheetMode() === 'edit' ? 'play' : 'edit');
    }
  };

  flash(message) {
    this.setState(s => ({ message, messageKey: s.messageKey + 1 }));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.setState({ message: '' }), 2000);
  }

  render() {
    const { mode, message, messageKey, collapsed } = this.state;
    const hint = message && (
      <div className="dnd-mode-hint" key={messageKey}>
        {message}
      </div>
    );
    if (collapsed) {
      const current = MODES.find(m => m.id === mode) || MODES[0];
      const Icon = current.icon;
      return (
        <div className="dnd-mode-toggle collapsed">
          <button type="button" className="on" onClick={() => this.setCollapsed(false)} data-tip={`${current.label} mode. Click to show the modes`}>
            <Icon />
            <Chevron />
          </button>
          {hint}
        </div>
      );
    }
    return (
      <div className="dnd-mode-toggle">
        {MODES.map(m => {
          const Icon = m.icon;
          return (
            <button type="button" key={m.id} className={mode === m.id ? 'on' : ''} onClick={() => setSheetMode(m.id)} data-tip={m.tip}>
              <Icon />
              <span>{m.label}</span>
            </button>
          );
        })}
        <button type="button" className="dnd-mode-hide" onClick={() => this.setCollapsed(true)} data-tip="Hide the mode switch">
          <Chevron up />
        </button>
        {hint}
      </div>
    );
  }
}
