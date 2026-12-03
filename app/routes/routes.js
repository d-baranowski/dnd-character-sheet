/* eslint flowtype-errors/show-errors: 0 */
import React from 'react';
import App from '../App';
import Navigation from './navigation';
import Desk from '../home-page/desk/Desk';
import CampfireContainer from '../form/CampfireContainer';
import SynchronizationComponent from '../synchronisation/SynchronizationComponent';
import Notification from '../notifications/Notification';

class routes extends React.PureComponent {
  render() {
    return (
      <App>
        <SynchronizationComponent />
        <Navigation />
        <CampfireContainer />
        <Notification />
        {/* All open pages side by side; the tabs toggle them. */}
        <Desk />
      </App>
    );
  }
}

export default routes;
