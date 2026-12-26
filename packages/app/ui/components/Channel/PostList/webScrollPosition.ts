/** How near the edge counts as at it: a zoomed page leaves part of a pixel. */
const AT_EDGE = 2;

/** Rows remembered to hold the place, in case the first of them goes away. */
const HELD_ROWS = 8;

type HeldRow = {
  row: Element;
  /** What it is laid out after. */
  above: Element | null;
  top: number;
  bottom: number;
};

/**
 * The one thing that decides where a web conversation is scrolled to. It
 * holds one of three places, and puts it right after a layout and before the
 * browser paints, so a late image or a page of history never shows a frame out
 * of place:
 *
 * - `edge`: the newest message. Only the reader scrolling off it lets go.
 * - `row`: the message the list opened on, until the reader scrolls.
 * - `reading`: wherever the reader scrolled to. Browsers that anchor scrolling
 *   hold this themselves, without interrupting a wheel or trackpad scroll.
 *
 * Safari does not anchor, and ends a fling when a script moves the list. So
 * there a chat is laid out from its end (`laysOutFromEnd`): its scroll
 * position counts up to 0 at the newest message, and a page of history lands
 * above without anything to correct.
 */
export class WebScrollPosition {
  /** The side new messages arrive on. */
  edge: 'start' | 'end' = 'end';

  /** False while newer pages are still loading, which the list stays above. */
  followsEdge = true;

  private place: 'edge' | 'row' | 'reading' = 'reading';
  private held: HeldRow[] = [];
  /** A smooth scroll to the edge is under way. */
  private isTravelling = false;
  /** As this last saw it: any other scroll position is the reader's doing. */
  private last = { top: 0, contentHeight: 0 };
  /** The list is moving, under the reader's finger or after it. */
  private isMoving = false;
  /** Scrolling put off until the list stops, made up by a margin until then. */
  private owed = 0;

  constructor(
    private scroller: HTMLElement,
    private content: HTMLElement,
    /** The list's rows, in the order they are laid out. */
    private getRows: () => ArrayLike<Element>,
    private options: {
      /** The browser holds the place as content above it changes size. */
      anchorsScrolling: boolean;
      /** Leave the list where it is when only its frame resizes. */
      ignoresFrameResize: boolean;
    }
  ) {
    this.hold('reading');
  }

  get isFollowing() {
    return this.place === 'edge';
  }

  get laysOutFromEnd() {
    return this.edge === 'end' && !this.options.anchorsScrolling;
  }

  /** Goes to the newest message and stays there. */
  followEdge({ animated = false } = {}) {
    this.payOwed();
    this.hold('edge');
    this.isTravelling = animated && !this.isAtEdge();
    this.goToEdge();
    this.remember();
  }

  /** Holds the row the list opened on where it now is. */
  holdRow(row: Element) {
    this.payOwed();
    this.isTravelling = false;
    this.hold(this.isAtEdge() ? 'edge' : 'row');
    this.held = [this.measure(row)];
    this.remember();
  }

  /** The list is being scrolled somewhere other than the edge. */
  letGo() {
    this.payOwed();
    this.isTravelling = false;
    this.hold('reading');
    this.remember();
  }

  /** The scroller scrolled, by the reader or not. */
  onScroll() {
    this.isMoving = true;
    this.noticeReader();
    if (this.isTravelling && this.isAtEdge()) this.isTravelling = false;
  }

  /** The scroller came to rest. */
  onScrollEnd() {
    this.isMoving = false;
    this.payOwed();
    this.remember();
  }

  /** The content or the scroller changed size. Called between layout and paint. */
  onResize() {
    this.noticeReader();
    if (this.place === 'edge' && !(this.laysOutFromEnd && !this.followsEdge)) {
      const isFrameAlone =
        this.scroller.scrollHeight === this.last.contentHeight;
      if (
        this.followsEdge &&
        !(isFrameAlone && this.options.ignoresFrameResize)
      ) {
        this.goToEdge();
      }
    } else if (this.holdsRows()) {
      const held = this.held.find(({ row }) => row.isConnected);
      if (held) {
        const now = this.measure(held.row);
        // A date or an author heads a message only after certain others, so a
        // new neighbour above, as an older page brings, can take it away. The
        // message under it is what stays.
        const moved =
          now.above === held.above
            ? now.top - held.top
            : now.bottom - held.bottom;
        if (moved !== 0) this.moveBy(moved);
        if (now.above !== held.above) {
          held.above = now.above;
          held.top = now.top - moved;
        }
      }
    }
    this.remember();
  }

  private moveBy(distance: number) {
    if (this.laysOutFromEnd && this.isMoving) {
      this.owed += distance;
      this.content.style.marginBottom = `${this.owed}px`;
    } else {
      this.scroller.scrollTop += distance;
    }
  }

  private payOwed() {
    if (this.owed === 0) return;
    const { owed } = this;
    this.owed = 0;
    this.content.style.marginBottom = '';
    this.scroller.scrollTop += owed;
  }

  /** The scroll position at the end of the list. */
  private get limit() {
    return this.laysOutFromEnd
      ? 0
      : this.scroller.scrollHeight - this.scroller.clientHeight;
  }

  private isAtEdge() {
    // What is owed is newer than the end the list can be scrolled to.
    if (this.owed !== 0) return false;
    const { scrollTop } = this.scroller;
    return this.edge === 'start'
      ? scrollTop <= AT_EDGE
      : scrollTop >= this.limit - AT_EDGE;
  }

  private goToEdge() {
    this.scroller.scrollTo({
      top: this.edge === 'start' ? 0 : this.limit,
      behavior: this.isTravelling ? 'smooth' : 'instant',
    });
  }

  private hold(place: typeof this.place) {
    this.place = place;
    // Two things correcting the same change would move it twice.
    this.scroller.style.overflowAnchor = place === 'reading' ? '' : 'none';
  }

  private noticeReader() {
    const { scrollTop, scrollHeight } = this.scroller;
    const moved = scrollTop - this.last.top;
    if (Math.abs(moved) <= 1) return;
    const heldRows = this.holdsRows();
    const isLeaving = this.edge === 'start' ? moved > 0 : moved < 0;
    if (!this.isTravelling || isLeaving) {
      this.isTravelling = false;
      this.hold(this.isAtEdge() ? 'edge' : 'reading');
    }
    if (
      heldRows &&
      this.place === 'reading' &&
      !this.options.anchorsScrolling &&
      scrollHeight !== this.last.contentHeight
    ) {
      // The content changed too, and `onResize` has yet to make up for it. The
      // rows are already out of place, so work out where the scroll alone
      // would have put them.
      for (const held of this.held) {
        held.top -= moved;
        held.bottom -= moved;
      }
      this.last.top = scrollTop;
      return;
    }
    this.remember();
  }

  /** Whether this, rather than the browser, keeps the rows in place. */
  private holdsRows() {
    switch (this.place) {
      case 'row':
        return true;
      case 'edge':
        // Laid out from the end, the list would go along with newer pages.
        return this.laysOutFromEnd;
      case 'reading':
        // Browsers do not anchor a list that is scrolled to its top.
        return !this.options.anchorsScrolling || this.last.top <= 0;
    }
  }

  private remember() {
    const { scrollTop, scrollHeight } = this.scroller;
    this.last = { top: scrollTop, contentHeight: scrollHeight };
    // A held row keeps its first place: scroll positions round to a pixel, and
    // measuring it again would let that add up.
    if (this.place !== 'row' && this.holdsRows()) {
      this.held = this.rowsInView();
    }
  }

  /** Where a row is, from the top of the view. */
  private measure(row: Element): HeldRow {
    const view = this.scroller.getBoundingClientRect();
    const { top, bottom } = row.getBoundingClientRect();
    return {
      row,
      above: row.previousElementSibling,
      top: top - view.top,
      bottom: bottom - view.top,
    };
  }

  /**
   * The first rows that start in view, so one that grows above the fold does
   * not push them down; or the row filling the view.
   */
  private rowsInView(): HeldRow[] {
    const rows = this.getRows();
    let low = 0;
    let high = rows.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (this.measure(rows[middle]).top < 0) low = middle + 1;
      else high = middle;
    }
    if (
      low > 0 &&
      (low === rows.length ||
        this.measure(rows[low]).top >= this.scroller.clientHeight)
    ) {
      low -= 1;
    }
    return Array.from(
      { length: Math.min(HELD_ROWS, rows.length - low) },
      (_, index) => this.measure(rows[low + index])
    );
  }
}
