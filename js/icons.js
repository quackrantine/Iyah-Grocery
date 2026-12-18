/*
 * Small inline icon set. Static, trusted markup only — never pass user text here.
 * Exposes window.iconSvg(name) and window.GROCERY_ICONS.
 */
(function () {
  'use strict';

  const PATHS = {
    store:
      '<path d="M12 21s7-5.7 7-11a7 7 0 1 0-14 0c0 5.3 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/>',
    wallet:
      '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6.5A2.5 2.5 0 0 1 4 16.5v-9Z"/><path d="M4 8h13"/><circle cx="16.5" cy="13" r="1.1"/>',
    menu:
      '<circle cx="5.5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
    check: '<path d="M4.5 12.5l5 5L20 6.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/>',
    backup:
      '<path d="M7 7h9a4 4 0 0 1 0 8h-1"/><path d="M10 4L7 7l3 3"/><path d="M17 17H8a4 4 0 0 1 0-8h1"/><path d="M14 20l3-3-3-3"/>',
    help:
      '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.7 2.2c-.8.5-1.3 1-1.3 2"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/>',
    trash:
      '<path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>',
    sun:
      '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19"/>',
    moon: '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z"/>',
    download: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 21h16"/>',
    bag: '<path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    egg: '<path d="M12 3.2c3.7 0 6.6 5.4 6.6 9.4a6.6 6.6 0 0 1-13.2 0c0-4 2.9-9.4 6.6-9.4Z"/>',
    meat:
      '<path d="M8 16l8-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M7 17l-1 1M17 7l1-1"/>',
    hotdog:
      '<path d="M4 13.5C4 10.5 6.5 8 9.5 8h5c3 0 5.5 2.5 5.5 5.5S17.5 19 14.5 19h-5C6.5 19 4 16.5 4 13.5Z"/><path d="M7 15.8c1.8-3 4.3-4.5 7.3-5.1 1.4-.3 2.9-.3 4.5 0"/><path d="M8.5 11c.8.9.8 1.8 0 2.7s-.8 1.8 0 2.7"/>',
    fish:
      '<path d="M5 12c2-3 5-4.5 8-4.5 3 0 5.5 1.8 7 4.5-1.5 2.7-4 4.5-7 4.5-3 0-6-1.5-8-4.5Z"/><path d="M5 12L2.5 9M5 12l-2.5 3"/><circle cx="16.5" cy="11" r=".8" fill="currentColor" stroke="none"/>',
    leaf:
      '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z"/><path d="M2 21c0-3 1.9-5.5 5-7"/>',
    fruit:
      '<path d="M12 8.5c-1.5-1.4-4.3-1.5-6 .8-2 2.8-1.3 7.4 1.2 10.2 1.4 1.6 3.2 1.8 4.8.9 1.6.9 3.4.7 4.8-.9 2.5-2.8 3.2-7.4 1.2-10.2-1.7-2.3-4.5-2.2-6-.8Z"/><path d="M12 8.5c0-2.2 1.4-4.2 3.7-4.9"/><path d="M12 5.5c-1.8-.1-3.2-.8-4-2.1"/>',
    can:
      '<path d="M7 5.5h10v13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-13Z"/><path d="M7 5.5c0-1.4 2.2-2.5 5-2.5s5 1.1 5 2.5"/><path d="M7 8.5c1.4.8 3.1 1.2 5 1.2s3.6-.4 5-1.2"/>',
    noodles:
      '<path d="M4 12h16a8 8 0 0 1-16 0Z"/><path d="M8 3.5l2 6M13 3.5l1 6"/><path d="M4 21h16"/>',
    rice:
      '<path d="M4 13h16a8 8 0 0 1-16 0Z"/><path d="M8 13c.3-2.3 1.8-3.8 4-3.8s3.7 1.5 4 3.8"/><path d="M9.5 6.5c0-.8.7-1.2.7-2M13.5 6.5c0-.8.7-1.2.7-2"/><path d="M4.5 21h15"/>',
    bread:
      '<path d="M4.5 10.5c0-3.2 3.2-5.2 7.5-5.2s7.5 2 7.5 5.2V17a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-6.5Z"/><path d="M8 11.5v4.5M12 11v5M16 11.5v4.5"/>',
    cup:
      '<path d="M5 8h11v6.5A4.5 4.5 0 0 1 11.5 19h-2A4.5 4.5 0 0 1 5 14.5V8Z"/><path d="M16 9.5h1.8a2.8 2.8 0 0 1 0 5.6H16"/><path d="M8 4.5c0 .8-.8 1.2-.8 2M11 4.5c0 .8-.8 1.2-.8 2"/>',
    dairy:
      '<path d="M7 20V8l5-4 5 4v12a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1Z"/><path d="M7 8h10"/><path d="M12 4v4"/><path d="M10 12.5h4"/>',
    drinks:
      '<path d="M6 8h12l-1.3 12H7.3L6 8Z"/><path d="M5 8h14"/><path d="M14 8l1.5-4"/><path d="M10 12.5c1 .7 1.4 1.8 1.4 3"/>',
    condiments:
      '<path d="M10 3h4v3l1.5 2.2V20a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V8.2L10 6V3Z"/><path d="M10 6h4"/><path d="M9.5 12h5"/><path d="M9.5 16h5"/>',
    snack:
      '<circle cx="12" cy="12" r="8.5"/><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="15" r="1" fill="currentColor" stroke="none"/><circle cx="9.5" cy="14.5" r="1" fill="currentColor" stroke="none"/><circle cx="14.5" cy="14.5" r="1" fill="currentColor" stroke="none"/>',
    household:
      '<path d="M9 3h6v3l2 3v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9l2-3V3Z"/><path d="M7 12h10"/><path d="M18 6h3M18 9h2"/>',
    pantry:
      '<path d="M4 8l8-4 8 4v10l-8 4-8-4V8Z"/><path d="M4 8l8 4 8-4M12 12v10"/>',
    tag: '<path d="M20 12.5 12.5 20 4 11.5V4h7.5L20 12.5Z"/><circle cx="8.5" cy="8.5" r="1.2"/>',
    chevron: '<path d="M6 9l6 6 6-6"/>',
    receipt:
      '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/>',
  };

  window.GROCERY_ICONS = PATHS;

  window.iconSvg = function (name) {
    const body = PATHS[name] || PATHS.tag;
    return (
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      body +
      '</svg>'
    );
  };
})();
