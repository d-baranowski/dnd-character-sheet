// Hit dice dialog: what's left per die type, spend one (rolled with the dice
// roller, healing die + Con), or adjust by hand.
import React from 'react';
import ReactDOM from 'react-dom';
import { connect } from 'react-redux';
import { setModalVisibility, decrementDie, incrementDie } from './state/hitDiceActions';
import { hitDicePool, spendHitDie } from '../../../../../dice/control';
import { abilityModifier } from '../../../../../dice/character';
import { formatModifier } from '../../../../../dice/engine';

class HitDiceSelector extends React.PureComponent {
  close = () => this.props.setModalVisibility(false);

  spend = die => {
    this.close();
    try {
      spendHitDie({ die });
    } catch (e) {
      console.error(e);
    }
  };

  render() {
    const { open } = this.props;
    if (!open) return null;
    // Rendered into <body>: this component sits inside the sheet's SVG.
    return ReactDOM.createPortal(this.renderDialog(), document.body);
  }

  renderDialog() {
    const { dice, con } = this.props;
    const types = Object.keys(dice.total).sort((a, b) => parseInt(b.slice(1), 10) - parseInt(a.slice(1), 10));
    return (
      <div className="dnd-dialog-backdrop" onClick={this.close} role="presentation">
        <div className="dnd-dialog" onClick={e => e.stopPropagation()} role="presentation">
          <div className="dnd-dialog-head">
            <span>Hit Dice</span>
            <button type="button" className="dnd-icon-btn" onClick={this.close} title="Close">
              ×
            </button>
          </div>
          {types.length === 0 && <p className="dnd-dialog-note">Set a class level to get hit dice.</p>}
          {types.map(die => {
            const left = dice.left[die];
            const total = dice.total[die];
            return (
              <div className="dnd-hd-row" key={die}>
                <span className="dnd-hd-die">{die}</span>
                <span className="dnd-hd-count">
                  {left} / {total} left
                </span>
                <button type="button" className="dnd-hd-adjust" disabled={left <= 0} onClick={() => this.props.decrementDie(die)} title="Mark one spent">
                  −
                </button>
                <button type="button" className="dnd-hd-adjust" disabled={left >= total} onClick={() => this.props.incrementDie(die)} title="Regain one">
                  +
                </button>
                <button type="button" className="dnd-hd-spend" disabled={left <= 0} onClick={() => this.spend(die)}>
                  Spend &amp; roll
                </button>
              </div>
            );
          })}
          <p className="dnd-dialog-note">
            On a short rest, each die spent heals its roll {formatModifier(con)} (Constitution). A long rest at the
            campfire restores half your hit dice.
          </p>
        </div>
      </div>
    );
  }
}

const mapStateToProps = state => {
  const classes = state.homePageReducer.classesReducer.classes;
  const total = {};
  Object.values(classes).forEach(c => {
    const level = parseInt(c.level, 10) || 0;
    if (level > 0) total[c.hitDie] = (total[c.hitDie] || 0) + level;
  });
  return {
    open: state.homePageReducer.hitDiceReducer.modalVisible,
    con: abilityModifier(state, 'Constitution'),
    dice: { total, left: hitDicePool(state) }
  };
};

const mapDispatchToProps = dispatch => ({
  setModalVisibility: visible => dispatch(setModalVisibility(visible)),
  decrementDie: die => dispatch(decrementDie(die)),
  incrementDie: die => dispatch(incrementDie(die))
});

export default connect(mapStateToProps, mapDispatchToProps)(HitDiceSelector);
