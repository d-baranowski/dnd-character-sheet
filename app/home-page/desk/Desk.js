// The desk: every open sheet page side by side on one pan/zoom canvas,
// sharing one editor drawer. The tabs toggle pages on and off.
import React from 'react';
import { connect } from 'react-redux';
import MenuDrawer from '../menu-drawer/MenuDrawer';
import { Canvas, DeskContext, SHEET_WIDTH, SHEET_HEIGHT, PAGE_GAP } from '../character-sheet/PanZoom';
import PageOne from '../character-sheet/page-one/PageOne';
import Inventory from '../character-sheet/inventory/Inventory';
import Background from '../character-sheet/background/Background';
import Spells from '../character-sheet/spells/Spells';
import spellSlotsPerClass from '../character-sheet/spells/spellSlotsPerClass';
import { getOpenPages, getLastOpened, keepOnly, onPagesChanged } from './deskState';

// Spells(className) builds a component; build each once so it isn't remounted.
const spellPages = {};
export const pageComponent = path => {
  if (path === '/') return PageOne;
  if (path === '/equipment') return Inventory;
  if (path === '/background') return Background;
  const match = /^\/spells-of-(.+)$/.exec(path);
  if (match) {
    if (!spellPages[match[1]]) spellPages[match[1]] = Spells(match[1]);
    return spellPages[match[1]];
  }
  return null;
};

export const allPages = spellClasses => ['/', '/equipment', '/background', ...spellClasses.map(c => `/spells-of-${c}`)];

export const spellClassesOf = state =>
  Object.entries(state.homePageReducer.classesReducer.classes)
    .filter(([name, value]) => parseInt(value.level, 10) > 0 && spellSlotsPerClass[name])
    .map(([name]) => name);

/** Gives a component the open pages as a prop, kept current. */
export const withOpenPages = Component =>
  class WithOpenPages extends React.Component {
    state = { openPages: getOpenPages() };

    componentDidMount() {
      this.off = onPagesChanged(openPages => this.setState({ openPages }));
    }

    componentWillUnmount() {
      this.off();
    }

    render() {
      return <Component {...this.props} openPages={this.state.openPages} />;
    }
  };

class Desk extends React.Component {
  componentDidMount() {
    keepOnly(this.validPages());
  }

  componentDidUpdate() {
    keepOnly(this.validPages());
  }

  validPages() {
    return allPages(this.props.spellClasses);
  }

  render() {
    const pages = this.props.openPages.filter(p => pageComponent(p));
    const step = SHEET_WIDTH + PAGE_GAP;
    const width = pages.length * SHEET_WIDTH + (pages.length - 1) * PAGE_GAP;
    const last = getLastOpened();
    const focusIndex = last ? pages.indexOf(last) : -1;
    return (
      <MenuDrawer>
        <Canvas
          sheetWidth={width}
          sheetHeight={SHEET_HEIGHT}
          transparent
          layoutKey={pages.join('|')}
          focus={focusIndex === -1 ? null : { x: focusIndex * step, width: SHEET_WIDTH }}
        >
          {pages.map((path, index) => {
            const Page = pageComponent(path);
            return (
              <DeskContext.Provider key={path} value={{ offset: index * step, path }}>
                <Page />
              </DeskContext.Provider>
            );
          })}
        </Canvas>
      </MenuDrawer>
    );
  }
}

const mapStateToProps = state => ({
  spellClasses: spellClassesOf(state)
});

export default withOpenPages(connect(mapStateToProps)(Desk));
