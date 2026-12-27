// jsdom has no layout, so it doesn't implement scrollIntoView, which the bracket calls when a match opens.
if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};

// jsdom has no matchMedia, which Lock In's color-mode helpers read.
if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }) as MediaQueryList;
}

// jsdom has no modal dialogs, which the bracket opens a match's details in.
if (typeof HTMLDialogElement !== "undefined" && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
}

// jsdom has no popovers, which Squilp's Menu and Tooltip open.
if (typeof HTMLElement !== "undefined" && !HTMLElement.prototype.showPopover) {
  const matches = Element.prototype.matches;
  Element.prototype.matches = function (selector: string) {
    return selector === ":popover-open" ? this.hasAttribute("data-popover-open") : matches.call(this, selector);
  };
  HTMLElement.prototype.showPopover = function () {
    this.setAttribute("data-popover-open", "");
  };
  HTMLElement.prototype.hidePopover = function () {
    this.removeAttribute("data-popover-open");
  };
}
