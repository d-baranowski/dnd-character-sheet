// Play-mode reader for a sheet text field: full text, scrollable, with an
// Edit button that switches to pencil mode and starts editing the field.
import React from 'react';
import ReactDOM from 'react-dom';
import { onOpenReader } from './editMode';

export default class TextReader extends React.Component {
  state = { request: null };

  componentDidMount() {
    onOpenReader(request => this.setState({ request }));
    window.addEventListener('keydown', this.onKey);
  }

  componentWillUnmount() {
    window.removeEventListener('keydown', this.onKey);
  }

  onKey = event => {
    if (event.key === 'Escape' && this.state.request) this.close();
  };

  close = () => this.setState({ request: null });

  edit = () => {
    const { request } = this.state;
    this.close();
    if (request.onEdit) request.onEdit();
  };

  render() {
    const { request } = this.state;
    if (!request) return null;
    return ReactDOM.createPortal(
      <div className="dnd-dialog-backdrop" onClick={this.close} role="presentation">
        <div className="dnd-dialog dnd-reader" onClick={e => e.stopPropagation()} role="presentation">
          <div className="dnd-dialog-head">
            <span>{request.title}</span>
            <button type="button" className="dnd-icon-btn" onClick={this.close} data-tip="Close (Esc)">
              ×
            </button>
          </div>
          <div className="dnd-reader-text">{request.text || <em>Empty</em>}</div>
          <div className="dnd-reader-actions">
            <button type="button" onClick={this.edit}>
              Edit
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }
}
