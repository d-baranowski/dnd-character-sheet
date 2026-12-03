import React from 'react';
import { ReactSVGPanZoom } from 'react-svg-pan-zoom';
import SvgFilters from '../../svg-style/SvgFilters';

export const SHEET_WIDTH = 816;
export const SHEET_HEIGHT = 1056;
export const PAGE_GAP = 70;
const SCALE_MIN = 0.4;
const SCALE_MAX = 7;
// How much of the sheet (in screen px) must stay on screen when panning.
const KEEP_VISIBLE = 120;
// Pinch sensitivity: scale changes by e^(-deltaY * PINCH_SPEED) per wheel event.
const PINCH_SPEED = 0.01;
// Mouse wheel + Ctrl/Cmd (non-touchpad) sends big deltas; cap them per event.
const MAX_ZOOM_DELTA = 50;
const KEY_ZOOM_STEP = 1.2;
const KEY_PAN_STEP = 60;

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);

// Set by the desk around each open page: where that page sits on the canvas.
export const DeskContext = React.createContext(null);

/**
 * Sheet viewer tuned for a Mac touchpad:
 *  - two-finger scroll pans (both axes)
 *  - pinch zooms smoothly around the cursor (Ctrl/Cmd + mouse wheel too)
 *  - click-drag on empty space still pans
 *  - Cmd+0 fits the page, Cmd+= / Cmd+- zoom, arrow keys pan (outside inputs)
 */
export class Canvas extends React.PureComponent {
  state = {
    width: 0,
    height: 0
  };

  viewer = null;

  container = null;

  fitted = false;

  componentDidMount() {
    // Size from the page viewport (follows window resizes, devtools and
    // emulated sizes alike).
    window.addEventListener('resize', this.resizeToBounds);
    this.resizeToBounds();
    window.addEventListener('keydown', this.onKeyDown);
  }

  componentWillUnmount() {
    window.removeEventListener('resize', this.resizeToBounds);
    cancelAnimationFrame(this.anim);
    if (this.container) {
      this.container.removeEventListener('wheel', this.onWheel);
    }
    window.removeEventListener('keydown', this.onKeyDown);
  }

  setContainer = el => {
    if (this.container) {
      this.container.removeEventListener('wheel', this.onWheel);
    }
    this.container = el;
    if (el) {
      // Non-passive so the default (page scroll / browser zoom) can be prevented.
      el.addEventListener('wheel', this.onWheel, { passive: false });
    }
  };

  resizeToBounds = () => {
    setTimeout(() => {
      const bounds = { width: window.innerWidth, height: window.innerHeight };
      this.setState({ width: bounds.width, height: bounds.height }, () => {
        if (!this.fitted && this.viewer && bounds.width > 0) {
          this.fitted = true;
          this.fitPage();
        }
      });
    }, 0);
  };

  width() {
    return this.props.sheetWidth || SHEET_WIDTH;
  }

  height() {
    return this.props.sheetHeight || SHEET_HEIGHT;
  }

  componentDidUpdate(prev) {
    // Pages opened or closed: glide to the page that was opened, or refit.
    if (prev.layoutKey !== this.props.layoutKey && this.viewer) {
      if (this.props.focus) this.focusRegion(this.props.focus.x, this.props.focus.width);
      else this.fitPage();
    }
  }

  // Animate the view matrix to (a, e, f).
  animateTo(a, e, f) {
    const value = this.getValue();
    if (!value) return;
    cancelAnimationFrame(this.anim);
    const from = { a: value.a, e: value.e, f: value.f };
    const start = performance.now();
    const step = () => {
      const u = Math.min(1, (performance.now() - start) / 380);
      const k = 1 - (1 - u) ** 3;
      this.setMatrix(from.a + (a - from.a) * k, from.e + (e - from.e) * k, from.f + (f - from.f) * k);
      if (u < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }

  // Fit one page (canvas x .. x + width) into the window.
  focusRegion(x, width) {
    const value = this.getValue();
    if (!value || !value.viewerWidth) return;
    const margin = 24;
    const scale = clamp(
      Math.min((value.viewerWidth - margin * 2) / width, (value.viewerHeight - margin * 2) / this.height()),
      SCALE_MIN,
      SCALE_MAX
    );
    const e = (value.viewerWidth - width * scale) / 2 - x * scale;
    const f = Math.max(margin, (value.viewerHeight - this.height() * scale) / 2);
    this.animateTo(scale, e, f);
  }

  getValue() {
    return this.viewer ? this.viewer.getValue() : null;
  }

  // Keep at least KEEP_VISIBLE px of the sheet inside the viewer.
  clampValue(value) {
    const sheetW = this.width() * value.a;
    const sheetH = this.height() * value.d;
    const minE = KEEP_VISIBLE - sheetW;
    const maxE = value.viewerWidth - KEEP_VISIBLE;
    const minF = KEEP_VISIBLE - sheetH;
    const maxF = value.viewerHeight - KEEP_VISIBLE;
    return {
      ...value,
      e: clamp(value.e, minE, maxE),
      f: clamp(value.f, minF, maxF)
    };
  }

  setMatrix(a, e, f) {
    const value = this.getValue();
    if (!value) return;
    const next = this.clampValue({ ...value, a, d: a, e, f, lastAction: null });
    this.viewer.setValue(next);
  }

  panBy(dx, dy) {
    const value = this.getValue();
    if (!value) return;
    this.setMatrix(value.a, value.e + dx, value.f + dy);
  }

  zoomAt(viewerX, viewerY, factor) {
    const value = this.getValue();
    if (!value) return;
    const scale = clamp(value.a * factor, SCALE_MIN, SCALE_MAX);
    const realFactor = scale / value.a;
    // Keep the point under the cursor fixed.
    const e = viewerX - (viewerX - value.e) * realFactor;
    const f = viewerY - (viewerY - value.f) * realFactor;
    this.setMatrix(scale, e, f);
  }

  zoomCenter(factor) {
    const value = this.getValue();
    if (!value) return;
    this.zoomAt(value.viewerWidth / 2, value.viewerHeight / 2, factor);
  }

  // Fit the page width-or-height into the window with a small margin, top aligned.
  fitPage = () => {
    const value = this.getValue();
    if (!value || !value.viewerWidth) return;
    const margin = 24;
    const scale = clamp(
      Math.min(
        (value.viewerWidth - margin * 2) / this.width(),
        (value.viewerHeight - margin * 2) / this.height()
      ),
      SCALE_MIN,
      SCALE_MAX
    );
    const e = (value.viewerWidth - this.width() * scale) / 2;
    const f = Math.max(margin, (value.viewerHeight - this.height() * scale) / 2);
    this.setMatrix(scale, e, f);
  };

  onWheel = event => {
    event.preventDefault();
    const rect = this.container.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    // deltaMode 1 = lines (classic mouse wheels); normalise to px.
    const unit = event.deltaMode === 1 ? 16 : 1;
    const dx = event.deltaX * unit;
    const dy = event.deltaY * unit;

    if (event.ctrlKey || event.metaKey) {
      // Touchpad pinch arrives as wheel + ctrlKey with small deltas.
      const delta = clamp(dy, -MAX_ZOOM_DELTA, MAX_ZOOM_DELTA);
      this.zoomAt(x, y, Math.exp(-delta * PINCH_SPEED));
      return;
    }

    // Two-finger scroll pans; Shift turns a vertical mouse wheel horizontal.
    if (event.shiftKey && dx === 0) {
      this.panBy(-dy, 0);
    } else {
      this.panBy(-dx, -dy);
    }
  };

  onKeyDown = event => {
    const target = event.target;
    const typing =
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable);
    const mod = event.metaKey || event.ctrlKey;

    if (mod && (event.key === '0' || event.key === ')')) {
      event.preventDefault();
      this.fitPage();
    } else if (mod && (event.key === '=' || event.key === '+')) {
      event.preventDefault();
      this.zoomCenter(KEY_ZOOM_STEP);
    } else if (mod && (event.key === '-' || event.key === '_')) {
      event.preventDefault();
      this.zoomCenter(1 / KEY_ZOOM_STEP);
    } else if (!typing && !mod) {
      const moves = {
        ArrowUp: [0, KEY_PAN_STEP],
        ArrowDown: [0, -KEY_PAN_STEP],
        ArrowLeft: [KEY_PAN_STEP, 0],
        ArrowRight: [-KEY_PAN_STEP, 0]
      };
      if (moves[event.key]) {
        event.preventDefault();
        this.panBy(...moves[event.key]);
      }
    }
  };

  render() {
    return (
      <div ref={this.setContainer}>
        <ReactSVGPanZoom
          ref={viewer => {
            this.viewer = viewer;
          }}
          detectAutoPan={false}
          detectWheel={false}
          width={this.state.width}
          height={this.state.height}
          tool="auto"
          miniaturePosition="none"
          toolbarPosition="none"
          scaleFactorMax={SCALE_MAX}
          scaleFactorMin={SCALE_MIN}
          disableDoubleClickZoomWithToolAuto
          SVGBackground={this.props.transparent ? 'transparent' : '#fff'}
        >
          <svg height={this.height()} width={this.width()}>
            <defs>
              <SvgFilters />
              <filter id="dnd-paper-shadow" x="-5%" y="-5%" width="110%" height="110%">
                <feDropShadow dx="0" dy="4" stdDeviation="6" floodOpacity="0.35" />
              </filter>
            </defs>
            {this.props.children}
          </svg>
        </ReactSVGPanZoom>
      </div>
    );
  }
}

/**
 * A page's drawing surface. On the desk it is one sheet of paper at its
 * place on the shared canvas; on its own it is a full pan/zoom viewer.
 */
const PanZoom = ({ children }) => (
  <DeskContext.Consumer>
    {desk =>
      desk ? (
        <svg x={desk.offset} y={0} width={SHEET_WIDTH} height={SHEET_HEIGHT} overflow="visible">
          <rect width={SHEET_WIDTH} height={SHEET_HEIGHT} fill="#fff" filter={desk.print ? undefined : 'url(#dnd-paper-shadow)'} />
          {children}
        </svg>
      ) : (
        <Canvas>{children}</Canvas>
      )
    }
  </DeskContext.Consumer>
);

export default PanZoom;
