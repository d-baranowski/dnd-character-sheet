// Mouse (play) / pencil (edit) switch, top of the window. Cmd/Ctrl+E toggles.
import React from 'react';
import { isEditing, setEditing, onEditing, onEditBlocked } from './editMode';

const MouseIcon = () => (
  <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
    <path d="M6 3l12 9-5.2 1.1 3 6.2-2.5 1.2-3-6.3L6 18z" fill="currentColor" />
  </svg>
);

const PencilIcon = () => (
  <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
    <path d="M4 20l1-5L15.5 4.5a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L9 19z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    <path d="M13.5 6.5l4 4" stroke="currentColor" strokeWidth="2" />
  </svg>
);

export default class ModeToggle extends React.Component {
  state = { editing: isEditing(), nudge: 0 };

  componentDidMount() {
    this.off = onEditing(editing => this.setState({ editing }));
    // Something tried to open an editor in mouse mode: point at the pencil.
    onEditBlocked(() => {
      this.setState(s => ({ nudge: s.nudge + 1 }));
      clearTimeout(this.nudgeTimer);
      this.nudgeTimer = setTimeout(() => this.setState({ nudge: 0 }), 2200);
    });
    window.addEventListener('keydown', this.onKey);
  }

  componentWillUnmount() {
    this.off();
    window.removeEventListener('keydown', this.onKey);
  }

  onKey = event => {
    if ((event.metaKey || event.ctrlKey) && (event.key === 'e' || event.key === 'E')) {
      event.preventDefault();
      setEditing(!isEditing());
    }
  };

  render() {
    const { editing, nudge } = this.state;
    return (
      <div className={`dnd-mode-toggle ${nudge ? 'nudge' : ''}`} key={nudge ? `n${nudge}` : 'm'}>
        <button type="button" className={editing ? '' : 'on'} onClick={() => setEditing(false)} data-tip="Play: click skills, saves and attacks to roll them (Cmd+E switches)">
          <MouseIcon />
          <span>Play</span>
        </button>
        <button type="button" className={editing ? 'on' : ''} onClick={() => setEditing(true)} data-tip="Edit: click any field to change it (Cmd+E switches)">
          <PencilIcon />
          <span>Edit</span>
        </button>
        {nudge > 0 && <div className="dnd-mode-hint">Switch to the pencil to edit</div>}
      </div>
    );
  }
}
