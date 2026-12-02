import React, { Component } from 'react';
import CampFire from './CampFire';
import { connect } from 'react-redux';

class CampfireContainer extends Component {
  state = {
    showConfirmation: false
  };

  constructor(props) {
    super(props);
  }

  showFireOverlay = () => {
    this.setState({ showConfirmation: false });
    const element = document.getElementById('fire-overlay');
    element.style.display = 'unset';
    element.style.opacity = 0;

    setTimeout(() => {
      element.style.opacity = 0.9;
    }, 0);

    setTimeout(() => {
      element.style.opacity = 0;
      setTimeout(() => {
        element.style.display = 'none';
      }, 1000);
    }, 1600);
    this.props.longRest();
  };

  componentDidMount() {
    document.addEventListener('mousedown', this.handleClickOutside);
  }

  componentWillUnmount() {
    document.removeEventListener('mousedown', this.handleClickOutside);
  }

  setWrapperRef = node => {
    this.wrapperRef = node;
  };

  handleClickOutside = event => {
    if (this.wrapperRef && !this.wrapperRef.contains(event.target)) {
      if (event.target.id === 'startLongRest') {
        return true;
      }
      this.setState({ showConfirmation: false });
    }
  };

  render() {
    return (
      <div>
        <CampFire
          onClick={event => {
            if (this.state.showConfirmation === false) {
              this.setState({ showConfirmation: true });
            }
          }}
        />
        <div
          ref={this.setWrapperRef}
          className={`dnd-rest-prompt no-select ${this.state.showConfirmation ? 'on' : ''}`}
        >
          <div className="dnd-rest-title">Long rest</div>
          <p>Take a long rest? Restores hit points, half your hit dice and spell slots.</p>
          <div className="dnd-rest-actions">
            <button
              type="button"
              className="dnd-rest-no"
              onClick={() => {
                this.setState({ showConfirmation: false });
              }}
            >
              Not now
            </button>
            <button
              type="button"
              className="dnd-rest-yes"
              onClick={() => {
                this.showFireOverlay();
              }}
            >
              Rest
            </button>
          </div>
        </div>
        <div style={{ display: 'none', opacity: 0 }} id="fire-overlay" />
      </div>
    );
  }
}

CampfireContainer.propTypes = {};

const mapStateToProps = state => ({});

const mapDispatchToProps = dispatch => ({
  longRest: () => dispatch({ type: 'LONG_REST' })
});

export default connect(mapStateToProps, mapDispatchToProps)(CampfireContainer);
