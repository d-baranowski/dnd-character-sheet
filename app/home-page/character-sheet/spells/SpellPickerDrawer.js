import React from 'react';
import { connect } from 'react-redux';
import spells from './spells.json';
import drawerRoute from '../../menu-drawer/drawerRoute';
import styles from '../../../form/ListPickerDrawer.css';
import { readSpell, pickSpell } from './spellsActions';
import { closeDrawer } from '../../menu-drawer/state/menuDrawerActions';

export const SpellsDrawerRoute = 'Spells';

class SpellsDrawer extends React.PureComponent {
  allPossibleValues = () =>
    spells.byClass[this.props.spellCastingClass][this.props.level].sort(
      (a, b) => {
        if (a.name < b.name) return -1;
        if (a.name > b.name) return 1;
        return 0;
      }
    );

  render() {
    const matchingSpells = [
      'New Spell',
      ...this.allPossibleValues().filter(spellName =>
        spellName.toUpperCase().includes(this.props.searchTerm.toUpperCase())
      )
    ];

    return (
      <div>
        {matchingSpells.map(spellName => (
          <div className="dnd-list-row">
            <h3
              style={{ display: 'inline-block' }}
              key={spellName}
              className={`${styles.itemName} dnd-list-name`}
              onClick={() => this.props.readSpell(spellName)}
            >
              {spellName}
            </h3>
            <svg
              onClick={() => this.props.pickSpell(spellName, this.props.level)}
              className={`${styles.addItem} dnd-list-add`}
              width={20}
              height={20}
            >
              <use xlinkHref="#icon-add" />
            </svg>
          </div>
        ))}
      </div>
    );
  }
}

const mapStateToProps = state => ({});
const mapDispatchToProps = (dispatch, ownProps) => ({
  readSpell: spellName => dispatch(readSpell(spellName)),
  pickSpell: (spellName, level) => {
    dispatch(pickSpell(spellName, level, ownProps.spellCastingClass));
    dispatch(closeDrawer());
  }
});

export default drawerRoute(SpellsDrawerRoute)(
  connect(mapStateToProps, mapDispatchToProps)(SpellsDrawer)
);
