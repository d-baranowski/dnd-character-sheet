// Export every sheet page to a PDF (US Letter, one sheet per page).
// Renders all pages into a print-only layer, then asks the main process to
// printToPDF and save it. Triggered by File > Export PDF (Cmd+Shift+E).
import React from 'react';
import ReactDOM from 'react-dom';
import { connect } from 'react-redux';
import { DeskContext, SHEET_WIDTH, SHEET_HEIGHT } from '../home-page/character-sheet/PanZoom';
import { allPages, pageComponent, spellClassesOf } from '../home-page/desk/Desk';
import SvgFilters from '../svg-style/SvgFilters';
import { characterName } from './character';

const { ipcRenderer } = require('electron');

class PdfExport extends React.Component {
  state = { printing: false, busy: false, message: '' };

  componentDidMount() {
    // File > Export PDF in the main menu.
    ipcRenderer.on('pdf:request', this.export);
  }

  componentWillUnmount() {
    ipcRenderer.removeListener('pdf:request', this.export);
  }

  export = async () => {
    if (this.state.busy) return;
    this.setState({ printing: true, busy: true, message: 'Preparing PDF…' });
    // Let the pages render and images decode before printing.
    await new Promise(r => setTimeout(r, 600));
    try {
      const result = await ipcRenderer.invoke('export-pdf', { name: this.props.name });
      this.setState({ message: result && result.path ? `Saved ${result.path.split('/').pop()}` : '' });
    } catch (e) {
      this.setState({ message: `PDF export failed: ${e.message}` });
    }
    this.setState({ printing: false, busy: false });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.setState({ message: '' }), 2600);
  };

  renderPrintLayer() {
    return ReactDOM.createPortal(
      <div className="dnd-print-root">
        {allPages(this.props.spellClasses).map(path => {
          const Page = pageComponent(path);
          return (
            <div className="dnd-print-page" key={path}>
              <svg width={SHEET_WIDTH} height={SHEET_HEIGHT} viewBox={`0 0 ${SHEET_WIDTH} ${SHEET_HEIGHT}`}>
                <defs>
                  <SvgFilters />
                </defs>
                <DeskContext.Provider value={{ offset: 0, path, print: true }}>
                  <Page />
                </DeskContext.Provider>
              </svg>
            </div>
          );
        })}
      </div>,
      document.body
    );
  }

  render() {
    const { printing, busy, message } = this.state;
    return (
      <React.Fragment>
        {message && <div className="dnd-pdf-message">{message}</div>}
        {printing && this.renderPrintLayer()}
      </React.Fragment>
    );
  }
}

const mapStateToProps = state => ({
  name: characterName(state),
  spellClasses: spellClassesOf(state)
});

export default connect(mapStateToProps)(PdfExport);
