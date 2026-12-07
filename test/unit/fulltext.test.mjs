// 1.9.28.1: the short start from LinkedIn's analytics page is replaced by the full post text,
// even when line breaks and flags differ. Different words are never overwritten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isFullerText } from '../../src/savepost.js';

const full = "🇩🇰Denmark's new permit opens soon.\n\nFrom 1 January, a salary can be enough.\n\n✅ Hospitality\n✅ Logistics\n\nWhat would you apply for?";
const snippet = "🇩🇰Denmark's new permit opens soon.\nFrom 1 January, a salary can be enough.\n✅ Hospitality\nLogi";

test('a snippet without the blank lines, cut mid word, is filled out', () => {
  assert.equal(isFullerText(snippet, full), true);
  assert.equal(isFullerText(snippet.replace('🇩🇰', ''), full), true, 'flag missing in one');
  assert.equal(isFullerText(snippet + ' …see more', full), true);
  assert.equal(isFullerText(snippet + '\n...more', full), true);
  assert.equal(isFullerText(snippet.replace(/'/g, '’'), full), true, 'curly apostrophe');
  assert.equal(isFullerText(snippet.slice(0, 60) + '�', full), true, 'an emoji cut in half');
});
test('the word LinkedIn puts before a hashtag does not break the match', () => {
  assert.equal(isFullerText('Three ways to get hired abroad this year\n#jobs and more', 'Three ways to get hired abroad this year\n\nhashtag\n#jobs and more of the story'), true);
});
test('empty is filled, an exact start is filled as before', () => {
  assert.equal(isFullerText('', full), true);
  assert.equal(isFullerText(null, full), true);
  assert.equal(isFullerText('Hi', 'Hi there'), true);
});
test('other words, a shorter text, or no text never overwrite', () => {
  assert.equal(isFullerText('A completely different post that someone wrote here.', full), false);
  assert.equal(isFullerText(full, snippet), false);
  assert.equal(isFullerText(full, full), false);
  assert.equal(isFullerText(snippet, ''), false);
  assert.equal(isFullerText(snippet, null), false);
  assert.equal(isFullerText('🎉🎉', 'Something else entirely, long enough to be a post'), false, 'only emoji is not a match for anything');
  assert.equal(isFullerText('Hi.\nAll', 'Hi, all of you are welcome to this very long post'), false, 'too little to be sure');
});
test('a long text that was written or edited here is not replaced on a loose match', () => {
  const long = ('This line was edited by hand in UNS.\n').repeat(12).trim();
  assert.ok(long.length > 300);
  assert.equal(isFullerText(long, long.replace(/\n/g, '\n\n') + '\nMore'), false);
});
test('a short post written here with its own blank lines is kept: the analytics start never has blank lines', () => {
  assert.equal(isFullerText('A short post written in UNS.\n\nWith its own spacing.', 'A short post written in UNS.\nWith its own spacing. And a bit more'), false);
});
