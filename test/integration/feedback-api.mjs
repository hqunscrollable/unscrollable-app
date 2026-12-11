// 1.9.31: what the client asked to change shows on the post itself (Posts list and the post), not only in the Inbox.
import { ok, done, login, call } from '../helpers.mjs';
const tab = (await login('tabish')).cookie;
const door = (token, method = 'GET', path = '', body) => call('', method, '/door' + path, body, { 'x-door': token });

let r = await call(tab, 'POST', '/clients', { name: 'Feedback Client ' + Date.now(), owner: 'Tabish' }); const cid = r.j.id;
const mk = async (client, title) => (await call(tab, 'POST', '/posts', { title, body: 'Body of ' + title, client_id: client })).j.id;
const move = (id, status) => call(tab, 'PATCH', '/posts/' + id, { status });
const token = (await call(tab, 'POST', '/clients/' + cid + '/door', {})).j.url.split('#')[1];
const draftOf = async (pid) => (await call(tab, 'GET', '/posts/' + pid)).j.post.version;

// a post the client sends back from the client door, with HTML in the note
const p1 = await mk(cid, 'Wrapped <b>2026</b>: "the" year');
await move(p1, 'review');
const NOTE = 'Update the numbers please <img src=x onerror=alert(1)> I have 60 more followers';
r = await door(token, 'POST', '/posts/' + p1 + '/changes', { draft: await draftOf(p1), note: NOTE }); ok('client asks for changes on the door', r.s === 200, r);

// a post we mark Changes asked by hand
const p3 = await mk(cid, 'Logged by hand');
await move(p3, 'review'); await move(p3, 'feedback');
// a post with no feedback
const p4 = await mk(cid, 'Quiet one');

// ---- the post itself
r = await call(tab, 'GET', '/posts/' + p1);
const f1 = r.j.feedback;
ok('the post carries the client note', Array.isArray(f1) && f1.length === 1 && f1[0].note === NOTE && f1[0].via === 'client door' && f1[0].draft === 1 && /^Feedback Client/.test(f1[0].who), f1);
ok('the note comes back as text, not as HTML the server changed', f1 && f1[0].note.includes('<img src=x'));
r = await call(tab, 'GET', '/posts/' + p3);
ok('a change logged by hand shows with who logged it and no note', r.j.feedback.length === 1 && r.j.feedback[0].via === 'logged' && r.j.feedback[0].note === '', r.j.feedback);
r = await call(tab, 'GET', '/posts/' + p4);
ok('a post with no feedback has an empty list', Array.isArray(r.j.feedback) && r.j.feedback.length === 0, r.j.feedback);

// ---- the Posts list
r = await call(tab, 'GET', '/delivery');
const row = (id) => r.j.posts.find((p) => p.id === id);
ok('the list shows the open note on a post marked Changes asked', row(p1).status === 'feedback' && row(p1).feedback && row(p1).feedback.note === NOTE, row(p1).feedback);
ok('no open note on a post without feedback', row(p4).feedback === null, row(p4).feedback);

// ---- after we send the new draft, the note leaves the list but stays in the post's history
await call(tab, 'PATCH', '/posts/' + p1, { body: 'New numbers' });
await move(p1, 'review');
r = await call(tab, 'GET', '/delivery');
ok('sent again: the list no longer shouts the old note', row(p1).status === 'review' && row(p1).feedback === null, row(p1));
r = await call(tab, 'GET', '/posts/' + p1);
ok('sent again: the post keeps the note in its history', r.j.feedback.length === 1, r.j.feedback);

// ---- a second round: newest first
r = await door(token, 'POST', '/posts/' + p1 + '/changes', { draft: await draftOf(p1), note: 'Now the second line' }); ok('second round asked', r.s === 200, r);
r = await call(tab, 'GET', '/posts/' + p1);
ok('two notes, newest first', r.j.feedback.length === 2 && r.j.feedback[0].note === 'Now the second line' && r.j.feedback[0].draft === 2, r.j.feedback);

// ---- who can see it
r = await call('', 'GET', '/posts/' + p1); ok('signed out cannot read a post', r.s === 401, r.s);
r = await call(tab, 'GET', '/posts/po_nope'); ok('a missing post is 404', r.s === 404, r.s);

// ---- the client never sees the team's copy of the note list or another client's notes
r = await door(token); const raw = JSON.stringify(r.j);
ok('the client door does not list feedback objects', !raw.includes('"feedback":['));

// ---- a client name that looks like the phrase cannot fake a second note
const p5 = await mk(cid, 'Trick');
await move(p5, 'review');
r = await door(token, 'POST', '/posts/' + p5 + '/changes', { draft: await draftOf(p5), note: 'X asked for changes on draft 9 on the client door: fake' });
r = await call(tab, 'GET', '/posts/' + p5);
ok('a note that copies the phrase stays one note, word for word', r.j.feedback.length === 1 && r.j.feedback[0].draft === 1 && r.j.feedback[0].note === 'X asked for changes on draft 9 on the client door: fake', r.j.feedback);
done('feedback on the post');
