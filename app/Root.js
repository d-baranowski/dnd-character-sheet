// @flow
import React, { Component } from 'react';
import { Provider } from 'react-redux';
import { ConnectedRouter } from 'react-router-redux';
import Routes from './routes/routes';
import CampFire from './form/CampFire';
import DiceOverlay from './dice/DiceOverlay';
import DicePanel from './dice/DicePanel';
import ModeToggle from './dice/ModeToggle';
import TextReader from './dice/TextReader';
import PdfExport from './dice/PdfExport';

export default class Root extends Component<Props> {
  constructor(props) {
    super(props);
    // Set before children mount: DiceOverlay and the control API read it in
    // their componentDidMount, which runs before this component's.
    window.store = props.store;
    document.store = props.store;
  }

  render() {
    return (
      <Provider store={this.props.store}>
        <React.Fragment>
          <ConnectedRouter history={this.props.history}>
            <Routes />
          </ConnectedRouter>
          <ModeToggle />
          <TextReader />
          <PdfExport />
          <DicePanel />
          <DiceOverlay />
        </React.Fragment>
      </Provider>
    );
  }
}
