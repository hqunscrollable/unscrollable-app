// Word level compare of two drafts (1.8.3). Pure function. Output pieces are 'same', 'add' (only in the new text) or 'del' (only in the old text).
// Joining the same and add pieces gives the new text exactly; joining the same and del pieces gives the old text exactly.
const tokens = (s) => (typeof s === 'string' ? s.match(/\s+|[\p{L}\p{N}_'’-]+|[^\s\p{L}\p{N}_]/gu) || [] : []);

export function wordDiff(a, b) {
  const x = tokens(a), y = tokens(b), n = x.length, m = y.length;
  if (!n && !m) return [];
  // longest common subsequence table, sizes are small because a post is at most 3,000 characters
  const w = m + 1, L = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * w + j] = x[i] === y[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
  const out = [];
  const push = (t, s) => { const last = out[out.length - 1]; if (last && last.t === t) last.s += s; else out.push({ t, s }); };
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { push('same', x[i]); i++; j++; }
    else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) push('del', x[i++]);
    else push('add', y[j++]);
  }
  while (i < n) push('del', x[i++]);
  while (j < m) push('add', y[j++]);
  return out;
}
