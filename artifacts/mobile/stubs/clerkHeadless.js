// Minimal Clerk headless stub for React Native / Expo Go.
// Replaces @clerk/clerk-js/headless to avoid browser-API crashes in Hermes.
//
// @clerk/react@5.54.0 contract required by this stub:
//   clerk.loaded                          boolean, true immediately
//   clerk.__internal_state                object with signInSignal/signUpSignal/__internal_effect
//   clerk.addListener(fn)                 returns unsubscribe function
//   clerk.setActive({ session })          activates session, emits to listeners
//   clerk.signOut()                       ends session
//   clerk.session / .user / .client       auth state getters
//   clerk.telemetry                       stub (noop)
//   clerk.sdkMetadata / .isStandardBrowser etc.

const KEY_CLIENT = '__clerk_client_jwt';

// Derive FAPI URL from publishable key: pk_(test|live)_<base64($domain)>
function getFapiUrl(pk) {
  try {
    const b64 = pk.replace(/^pk_(test|live)_/, '');
    // atob is polyfilled by Expo/Hermes
    const decoded = global.atob(b64);
    return 'https://' + decoded.replace(/\$$/, '');
  } catch (_) {
    return null;
  }
}

function buildClerkError(e) {
  const err = new Error(e.long_message || e.message || 'Clerk error');
  err.clerkError = true;
  err.errors = [e];
  return err;
}

async function fapiPost(url, body) {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await resp.json();
  if (json.errors && json.errors.length) throw buildClerkError(json.errors[0]);
  return json;
}

// ─────────────────────────────────────────────────────────────────────────────
// InternalState — satisfies clerk.__internal_state interface used by
// @clerk/react@5.54.0's useClerkSignal / useSignIn / useSignUp hooks.
// ─────────────────────────────────────────────────────────────────────────────
class InternalState {
  constructor(clerk) {
    this._clerk = clerk;
    this._effects = [];
    // Build stable proxy objects once; useSyncExternalStore requires referential
    // stability for the snapshot to avoid infinite re-renders.
    this._signInProxy = this._makeSignInProxy();
    this._signUpProxy = this._makeSignUpProxy();
  }

  // Called by useSyncExternalStore subscribe callback
  __internal_effect(fn) {
    this._effects.push(fn);
    return () => { this._effects = this._effects.filter(e => e !== fn); };
  }

  _notifyEffects() {
    this._effects.forEach(fn => { try { fn(); } catch (_) {} });
  }

  // useSignIn() destructures: { signIn, setActive, isLoaded }
  signInSignal() { return this._signInProxy; }

  // useSignUp() destructures: { signUp, setActive, isLoaded }
  signUpSignal() { return this._signUpProxy; }

  _makeSignInProxy() {
    const clerk = this._clerk;
    return {
      isLoaded: true,
      setActive: (opts) => clerk.setActive(opts),
      errors: [],
      fetchStatus: 'idle',
      // signIn resource — screens call signIn.create()/etc.
      signIn: clerk.signIn,
    };
  }

  _makeSignUpProxy() {
    const clerk = this._clerk;
    return {
      isLoaded: true,
      setActive: (opts) => clerk.setActive(opts),
      errors: [],
      fetchStatus: 'idle',
      signUp: clerk.signUp,
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Clerk — minimal implementation
// ─────────────────────────────────────────────────────────────────────────────
class Clerk {
  constructor(publishableKey, options) {
    this.publishableKey = publishableKey;
    this._opts = options || {};
    this._fapiUrl = getFapiUrl(publishableKey);
    this._tokenCache = this._opts.tokenCache;

    this._listeners = [];   // addListener callbacks
    this._jwt = null;
    this._sessionId = null;
    this._userId = null;
    this._clientData = null;

    // ── Required by @clerk/react ──────────────────────────────────────────
    // loaded = true IMMEDIATELY so _IsomorphicClerk skips .load() and calls
    // replayInterceptedInvocations(), which sets isomorphicClerk.clerkjs = this.
    this.loaded = true;
    this.status = 'ready';
    this.isStandardBrowser = false;
    this.instanceType = null;
    this.frontendApi = this._fapiUrl || '';
    this.sdkMetadata = { name: '@clerk/clerk-js', version: '5.0.0' };
    this.telemetry = { record: () => {} };

    // Lazy-initialised singletons
    this._signInResource = null;
    this._signUpResource = null;
    this._internalState = null;
  }

  // ── Auth state ────────────────────────────────────────────────────────────
  get session() {
    if (!this._sessionId) return null;
    const self = this;
    return {
      id: self._sessionId,
      status: 'active',
      userId: self._userId,
      user: self._userId ? { id: self._userId } : null,
      getToken: async () => self._jwt,
      end: async () => self._doSignOut(),
    };
  }
  get user() { return this._userId ? { id: this._userId } : null; }
  get client() {
    const s = this.session;
    return {
      sessions: s ? [s] : [],
      activeSessions: s ? [s] : [],
      lastActiveSession: s,
      lastActiveSessionId: this._sessionId,
      signIn: { __internal_future: this.signIn },
      signUp: { __internal_future: this.signUp },
    };
  }

  // ── Required by @clerk/react ──────────────────────────────────────────────
  get __internal_state() {
    if (!this._internalState) this._internalState = new InternalState(this);
    return this._internalState;
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────────
  async load() {
    try {
      const cached = await this._tokenCache?.getToken?.(KEY_CLIENT);
      if (cached) this._jwt = cached;
    } catch (_) {}
    this._emit();
  }

  addListener(fn) {
    this._listeners.push(fn);
    setTimeout(() => fn(this._state()), 0);
    return () => { this._listeners = this._listeners.filter(l => l !== fn); };
  }
  on() {}
  off() {}
  __internal_getOption(key) { return this._opts?.[key]; }

  // ── Session activation ────────────────────────────────────────────────────
  async setActive({ session }) {
    const sessionId = typeof session === 'string' ? session : session?.id;
    if (!sessionId) return;
    const sessions = this._clientData?.sessions || [];
    const found = sessions.find(s => s.id === sessionId);
    const jwt = found?.last_active_token?.jwt || null;
    const userId = found?.user?.id || found?.public_user_data?.user_id || null;
    if (jwt) {
      this._jwt = jwt;
      this._sessionId = sessionId;
      this._userId = userId;
      this._tokenCache?.saveToken?.(KEY_CLIENT, jwt).catch(() => {});
    }
    this._emit();
  }

  async signOut() { await this._doSignOut(); }

  async _doSignOut() {
    if (this._sessionId && this._jwt && this._fapiUrl) {
      try {
        await fetch(`${this._fapiUrl}/v1/client/sessions/${this._sessionId}/remove`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${this._jwt}` },
        });
      } catch (_) {}
    }
    this._jwt = null; this._sessionId = null; this._userId = null; this._clientData = null;
    this._tokenCache?.clearToken?.(KEY_CLIENT).catch(() => {});
    this._emit();
  }

  // ── Sign In resource ──────────────────────────────────────────────────────
  // Accessed via useSignIn() → signIn.create({ identifier, password })
  get signIn() {
    if (!this._signInResource) {
      const self = this;
      self._signInResource = {
        createdSessionId: null,
        status: null,
        create: async ({ identifier, password }) => {
          const data = await fapiPost(`${self._fapiUrl}/v1/client/sign_ins`, {
            identifier,
            password,
            strategy: 'password',
          });
          self._signInResource.status = data.response?.status;
          self._signInResource.createdSessionId = data.response?.created_session_id;
          self._clientData = data.client;
          self._internalState?._notifyEffects();
          return self._signInResource;
        },
      };
    }
    return this._signInResource;
  }

  // ── Sign Up resource ──────────────────────────────────────────────────────
  // Accessed via useSignUp() → signUp.create() / prepareEmailAddressVerification() / attemptEmailAddressVerification()
  get signUp() {
    if (!this._signUpResource) {
      const self = this;
      self._signUpResource = {
        _id: null,
        createdSessionId: null,
        status: null,
        create: async ({ emailAddress, password }) => {
          const data = await fapiPost(`${self._fapiUrl}/v1/client/sign_ups`, {
            email_address: emailAddress,
            password,
          });
          self._signUpResource._id = data.response?.id;
          self._signUpResource.status = data.response?.status;
          self._signUpResource.createdSessionId = data.response?.created_session_id;
          self._clientData = data.client;
          return self._signUpResource;
        },
        prepareEmailAddressVerification: async ({ strategy = 'email_code' } = {}) => {
          if (!self._signUpResource._id) throw new Error('No sign-up in progress');
          await fapiPost(
            `${self._fapiUrl}/v1/client/sign_ups/${self._signUpResource._id}/prepare_email_address_verification`,
            { strategy }
          );
          return self._signUpResource;
        },
        attemptEmailAddressVerification: async ({ code }) => {
          if (!self._signUpResource._id) throw new Error('No sign-up in progress');
          const data = await fapiPost(
            `${self._fapiUrl}/v1/client/sign_ups/${self._signUpResource._id}/attempt_email_address_verification`,
            { code }
          );
          self._signUpResource.status = data.response?.status;
          self._signUpResource.createdSessionId = data.response?.created_session_id;
          self._clientData = data.client;
          return self._signUpResource;
        },
      };
    }
    return this._signUpResource;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────
  _state() { return { user: this.user, session: this.session, client: this.client }; }

  _emit() {
    const s = this._state();
    this._listeners.forEach(fn => { try { fn(s); } catch (_) {} });
    this._internalState?._notifyEffects();
  }

  // URL builder stubs (navigation not used in native)
  buildSignInUrl() { return ''; }
  buildSignUpUrl() { return ''; }
  buildUserProfileUrl() { return ''; }
  buildAfterSignInUrl() { return ''; }
  buildAfterSignUpUrl() { return ''; }
  buildAfterSignOutUrl() { return ''; }
  buildUrlWithAuth(u) { return u || ''; }
  handleUnauthenticated() {}
}

module.exports = { Clerk };
