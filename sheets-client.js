/* Acknowledged form/iframe transport and browser-local quiz progress. */
(() => {
  'use strict';
  const PROTOCOL = 'money-actually-sheets-v1';
  const LEGACY_KEY = 'money-actually-sheets:' + location.pathname.replace(/[^/]*$/, '');
  const KEY = LEGACY_KEY + ':batch-v1';
  const cfg = window.MONEY_CONFIG || {};
  const localHost = ['localhost', '127.0.0.1'].includes(location.hostname);
  const localEndpoint = localHost && cfg.appsScriptUrl?.startsWith(location.origin + '/');
  const configured = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(cfg.appsScriptUrl || '') || !!localEndpoint;
  let memory = read(KEY) || {}, game = null, enteredAt = Date.now(), inFlight, lastStatus;

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); }
    catch { return null; }
  }
  function persist(next) {
    try { localStorage.setItem(KEY, JSON.stringify(next)); }
    catch { throw error(503, 'Allow browser storage to save your progress on this browser.'); }
    memory = next;
  }
  function id() { return crypto.randomUUID(); }
  function token() {
    return Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
  }
  function error(status, message) { return Object.assign(Error(message), {status}); }
  function status(message, kind) {
    if (lastStatus === message) return;
    lastStatus = message;
    document.dispatchEvent(new CustomEvent('money-save-status', {detail: {message, kind}}));
  }
  function expired() {
    return !!memory.draft && (memory.expired || Date.parse(memory.draft.expiresAt) <= Date.now());
  }
  function localStatus() {
    if (expired()) status('This draft has expired. Your answers are still on this browser.', 'warning');
    else if (memory.submission) status('Submission unconfirmed. Your answers are saved here. Retry to confirm.', 'error');
    else status('Progress saved on this browser.', 'saved');
  }
  function trusted(origin) {
    if (localEndpoint && origin === location.origin) return true;
    try {
      const u = new URL(origin);
      return u.protocol === 'https:' && (u.hostname === 'script.google.com' || u.hostname === 'script.googleusercontent.com' || u.hostname.endsWith('-script.googleusercontent.com'));
    } catch { return false; }
  }
  function request(action, auth, body, requestId = id()) {
    if (!configured) throw error(503, 'This study is not ready to collect responses yet. Please check back later.');
    return new Promise((resolve, reject) => {
      const nonce = id() + '-' + id(), name = 'money_' + id();
      const frame = document.createElement('iframe');
      frame.name = name; frame.hidden = true; frame.title = 'Study response collector';
      const form = document.createElement('form');
      form.method = 'POST'; form.action = cfg.appsScriptUrl; form.target = name; form.hidden = true;
      const input = document.createElement('input');
      input.type = 'hidden'; input.name = 'payload';
      input.value = JSON.stringify({protocol: PROTOCOL, nonce, returnOrigin: location.origin, action, token: auth, requestId, body});
      form.append(input);
      let timer;
      function cleanup() {
        clearTimeout(timer); window.removeEventListener('message', onMessage); form.remove(); frame.remove();
      }
      function onMessage(event) {
        const message = event.data;
        if (!trusted(event.origin) || !message || message.protocol !== PROTOCOL || message.nonce !== nonce) return;
        cleanup();
        if (message.ok) resolve(message.data);
        else reject(error(message.status || 503, message.error || 'The request could not be confirmed.'));
      }
      window.addEventListener('message', onMessage);
      timer = setTimeout(() => {
        cleanup();
        reject(error(504, 'We could not confirm the request. Please try again.'));
      }, 45000);
      document.body.append(frame, form);
      try { form.submit(); }
      catch (err) { cleanup(); reject(err); }
    });
  }

  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function sessionView() {
    return {session: storySession(game, memory.draft.revision + memory.draft.choices.length)};
  }
  function restoreDraft() {
    const draft = memory.draft;
    game = copy(draft.initial);
    for (const entry of draft.choices) MoneyGame.advanceBatch(game, entry, draft.rolls, draft.startedAt);
    enteredAt = Date.now();
    localStatus();
    return sessionView();
  }
  function rememberDraft(auth, response, participant, reflections = {}) {
    const {game: initial, rolls, startedAt, revision, expiresAt, legacy} = response;
    if (!initial || !rolls || !Number.isSafeInteger(startedAt) || !Number.isInteger(revision)) {
      throw error(503, 'The collector did not return a usable assignment. Please try again.');
    }
    const draft = {initial, rolls, startedAt, revision, expiresAt, participant: legacy ? null : participant, openedAt: Date.now(), choices: [], reflections};
    persist({token: auth, draft});
    return restoreDraft();
  }
  function acknowledge(auth, session, expiresAt, message = 'Responses submitted.') {
    const next = {token: auth, receipt: session, expiresAt};
    try { persist(next); }
    catch { memory = next; }
    game = null;
    status(message, 'saved');
    return {session};
  }
  async function prepare(start) {
    status('Getting your character…', 'saving');
    try {
      const response = await request('prepare', start.token, {previousToken: memory.token || ''});
      return rememberDraft(start.token, response, start.participant);
    } catch (err) {
      status('Assignment unconfirmed. Please try again.', 'error');
      throw err;
    }
  }
  function legacyReflections(saved, auth) {
    if (!saved.pending) return {};
    try {
      const {action, auth: pendingToken} = JSON.parse(saved.pending.signature);
      if (action === 'finish' && pendingToken === auth) return {...saved.pending.body, ticketRecall: saved.pending.body.ticketRecall ?? ''};
    } catch { /* The pending request predates the local draft. */ }
    return {};
  }
  async function restore() {
    if (memory.start && configured) return prepare(memory.start);
    if (memory.draft) return restoreDraft();
    if (memory.receipt) {
      if (Date.parse(memory.expiresAt) <= Date.now()) {
        persist({});
        return {session: null};
      }
      status('Responses submitted.', 'saved');
      return {session: memory.receipt};
    }
    const legacy = configured && read(LEGACY_KEY);
    for (const auth of new Set([legacy?.startToken, legacy?.token])) {
      if (!auth) continue;
      const response = await request('prepare', auth, {resume: true});
      if (response.session?.complete) return acknowledge(auth, response.session, response.expiresAt);
      if (response.game) return rememberDraft(auth, response, null, legacyReflections(legacy, auth));
    }
    return {session: null};
  }
  async function start(body) {
    if (!configured) throw error(503, 'This study is not ready to collect responses yet. Please check back later.');
    if (memory.draft && !expired()) throw error(409, 'Finish your current story before starting another.');
    const {gender, genderDescription, school, year, consent} = body;
    if (!gender || !year || consent !== true) throw error(400, 'Complete the participant form before starting.');
    if (gender === 'self_described' && !genderDescription?.trim()) throw error(400, 'Add your gender description or choose Prefer not to say.');
    const pending = {token: memory.start?.token || token(), participant: {gender, genderDescription, school, year, consent}};
    persist({...memory, start: pending});
    return prepare(pending);
  }
  function choose({choiceId, revision}) {
    const draft = memory.draft;
    if (!game || !draft || draft.revision + draft.choices.length !== revision) throw error(409, 'This scene has already changed.');
    if (expired()) throw error(401, 'This draft has expired. Start a new story to submit new responses.');
    const now = Date.now();
    const elapsedMs = Math.max(draft.choices.at(-1)?.elapsedMs || 0, now - draft.openedAt);
    const responseMs = Math.max(0, Math.min(now - enteredAt, draft.startedAt + elapsedMs - game.enteredAt));
    const entry = {state: game.node, choiceId, responseMs, elapsedMs};
    const next = copy(game);
    MoneyGame.advanceBatch(next, entry, draft.rolls, draft.startedAt);
    persist({...memory, draft: {...draft, choices: [...draft.choices, entry]}});
    game = next;
    enteredAt = now;
    localStatus();
    return sessionView();
  }
  function saveReflections(reflections) {
    if (!memory.draft || memory.submission) return;
    persist({...memory, draft: {...memory.draft, reflections}});
    localStatus();
  }
  async function sendSubmission(reflections) {
    const {draft, token: auth} = memory;
    if (!draft || game?.node !== 'wrap') throw error(400, 'Finish the story before submitting.');
    if (expired()) throw error(401, 'This draft has expired. Your answers are still on this browser.');
    const pending = memory.submission || {requestId: id(), body: {revision: draft.revision, participant: draft.participant, choices: draft.choices, reflections}};
    persist({...memory, submission: pending});
    status('Submitting your responses…', 'saving');
    try {
      const {session} = await request('submit', auth, pending.body, pending.requestId);
      if (!session?.complete || session.id !== draft.initial.id) throw error(503, 'We could not confirm that your responses were submitted.');
      return acknowledge(auth, session, draft.expiresAt);
    } catch (err) {
      if (err.status === 409) {
        const response = await request('prepare', auth, {resume: true}).catch(() => null);
        if (response?.session?.complete && response.session.id === draft.initial.id) {
          return acknowledge(auth, response.session, response.expiresAt, 'This story was already submitted. Showing its receipt.');
        }
      }
      if (err.status === 400 || err.status === 401) {
        const {submission, ...retry} = memory;
        if (err.status === 401) retry.expired = true;
        try { persist(retry); }
        catch { /* Keep the already-persisted answers and retry payload. */ }
        status('Submission failed. Your answers are saved on this browser.', 'error');
      } else localStatus();
      throw err;
    }
  }
  function submit(reflections) {
    if (!inFlight) inFlight = sendSubmission(reflections).finally(() => { inFlight = null; });
    return inFlight;
  }
  function api(path, body) {
    const url = new URL(path, location.origin);
    if (url.pathname === '/api/session') return body === undefined ? restore() : start(body);
    if (url.pathname === '/api/choice') return choose(body);
    if (url.pathname === '/api/finish') return submit(body);
    if (url.pathname === '/api/results') return request('results', memory.token, Object.fromEntries(url.searchParams));
    if (url.pathname === '/api/raffle') {
      if (!memory.receipt?.complete) throw error(403, 'Open your recap to enter the raffle.');
      return request(body === undefined ? 'privateRaffleStatus' : 'savePrivateRafflePhone', undefined, body ?? {});
    }
    throw error(404, 'This action is not available.');
  }
  window.MoneyStorage = {
    api, configured, expired, saveReflections,
    reflections: () => memory.draft?.reflections || {},
    submissionPending: () => !!memory.submission
  };
})();
