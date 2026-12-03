import React from 'react';
import { render } from 'react-dom';
import Root from './Root';
import { history } from './state/store/configureStore';
import store from './state/store/store';
import './app.global.scss';
import './paper-ui.global.scss';

const globalStore = store;

render(
  <Root store={globalStore} history={history} />,
  document.getElementById('root')
);
