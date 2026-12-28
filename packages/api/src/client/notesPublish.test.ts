import { expect, test } from 'vitest';

import { renderPublishedNoteHtml } from './notesPublish';

test('publishes reference links and literal HTML without exposing comments or activating markup', () => {
  const html = renderPublishedNoteHtml({
    title: 'Meeting',
    body: [
      'See [notes][n]<br />and <span>details</span>.',
      '**Room<br>** directions',
      '<div>Room A & B</div>',
      '<!-- draft only -->',
      '![map<!-- draft only -->][m]',
      '[n]: https://example.com/notes\n[m]: https://example.com/map.png',
    ].join('\n\n'),
  });

  expect(html).toContain(
    '<a href="https://example.com/notes">notes</a><br>and details.'
  );
  expect(html).toContain('&lt;div&gt;Room A &amp; B&lt;/div&gt;');
  expect(html).toContain('Room</strong><br> directions');
  expect(html).not.toContain('draft only');
  expect(html).toContain('<img src="https://example.com/map.png" alt="map">');
});

test('renderPublishedNoteHtml credits Sato in the footer and keeps the tlon.io link', () => {
  const html = renderPublishedNoteHtml({
    title: 'Published note',
    body: 'Hello',
  });

  expect(html).toContain(
    '<div class="tlon-published-footer">Published from <a href="https://tlon.io">Sato</a></div>'
  );
});

test('renderPublishedNoteHtml renders markdown list children as list items', () => {
  const html = renderPublishedNoteHtml({
    title: 'List note',
    body: '- first\n- second',
  });

  expect(html).toContain('<ul><li>first</li><li>second</li></ul>');
  expect(html).not.toContain('<ul><li><ul>');
});

test('renderPublishedNoteHtml renders markdown tables', () => {
  const html = renderPublishedNoteHtml({
    title: 'Table note',
    body: '| Name | Score |\n| :--- | ---: |\n| Alice | 10 |',
  });

  expect(html).toContain('<div class="tlon-table-scroll"><table><thead><tr>');
  expect(html).toContain(
    '<th class="tlon-table-data-cell" style="text-align:left"><div class="tlon-table-cell-content">Name</div></th>'
  );
  expect(html).toContain(
    '<td class="tlon-table-data-cell" style="text-align:left"><div class="tlon-table-cell-content">Alice</div></td>'
  );
  expect(html).toContain(
    'th{background:transparent;color:var(--tertiary-text);font-weight:400}'
  );
  expect(html).toContain('width:max-content;min-width:100%');
  expect(html).toContain(
    '<th class="tlon-table-spacer" aria-hidden="true"></th>'
  );
  expect(html).toContain('<div class="tlon-table-cell-content">Name</div>');
  expect(html).toContain(
    '.tlon-table-cell-content{display:inline-block;width:max-content;max-width:280px}'
  );
  expect(html).toContain('class="tlon-table-data-cell"');
  expect(html).toContain('tr{border-bottom:1px solid var(--border)}');
});
