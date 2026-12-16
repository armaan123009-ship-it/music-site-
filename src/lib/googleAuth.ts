import { syncUserProfile } from './supabaseDb';
import { signInWithGoogle as supabaseSignInWithGoogle } from './supabase';

export const GOOGLE_CLIENT_ID = import.meta.env.PUBLIC_GOOGLE_CLIENT_ID || "161268743227-d1dtao524e18tur2ilh6h7jmh6evujsj.apps.googleusercontent.com";

let latestOnSuccess: ((user: any) => void) | undefined;
let googleAuthInitialized = false;

const OAUTH_STATE_KEY = 'google_oauth_state';

function generateOAuthState(): string {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function buildGoogleProfile(info: any) {
    if (!info || !info.sub) {
        throw new Error('Invalid Google profile payload: missing subject identifier');
    }
    return {
        uid: String(info.sub),
        email: info.email || null,
        displayName: info.name || info.email?.split('@')[0] || 'Google Listener',
        photoURL: info.picture || null,
        emailVerified: Boolean(info.email_verified),
        provider: 'google',
        authProvider: 'google',
        providerData: [{ providerId: 'google.com' }]
    };
}

/**
 * Safely parse and validate claims of a Google ID token JWT payload
 */
export function parseJwt(token: string): any {
    try {
        const parts = token.split('.');
        if (parts.length !== 3 || !parts[1]) return null;
        const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(
            atob(base64)
                .split('')
                .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                .join('')
        );
        const payload = JSON.parse(jsonPayload);
        if (!payload || !payload.sub) return null;
        if (payload.exp && Date.now() >= payload.exp * 1000) return null;
        if (payload.aud && payload.aud !== GOOGLE_CLIENT_ID) return null;
        if (payload.iss && payload.iss !== 'https://accounts.google.com' && payload.iss !== 'accounts.google.com') {
            return null;
        }
        return payload;
    } catch (e) {
        console.warn('JWT parse notice:', e);
        return null;
    }
}

/**
 * Ensures Google Identity Services client script is loaded
 */
export function ensureGoogleScriptLoaded(): Promise<any> {
    return new Promise((resolve, reject) => {
        if (typeof window === 'undefined') return reject(new Error('Window unavailable'));
        const google = (window as any).google;
        if (google?.accounts?.oauth2 || google?.accounts?.id) {
            return resolve(google);
        }

        let script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]') as HTMLScriptElement;
        if (!script) {
            script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client';
            script.async = true;
            script.defer = true;
            document.head.appendChild(script);
        }

        script.addEventListener('load', () => {
            const g = (window as any).google;
            resolve(g);
        }, { once: true });

        script.addEventListener('error', () => {
            reject(new Error('Could not load Google authentication service'));
        }, { once: true });
    });
}

/**
 * Pre-initialize Google Identity Services so that tokenClient.requestAccessToken()
 * can be triggered synchronously upon user interaction (avoiding popup blockers).
 */
export async function initGoogleAuth(onSuccess?: (user: any) => void): Promise<void> {
    if (onSuccess) {
        latestOnSuccess = onSuccess;
    }
    try {
        const google = await ensureGoogleScriptLoaded();
        if (!google) return;

        // 1. Initialize Google ID Token / One-Tap & standard button handler
        if (google.accounts?.id && !googleAuthInitialized) {
            google.accounts.id.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: async (response: any) => {
                    if (response.credential) {
                        const payload = parseJwt(response.credential);
                        if (payload) {
                            const profile = buildGoogleProfile(payload);
                            const synced = await syncUserProfile(profile);
                            if (latestOnSuccess) latestOnSuccess(synced);
                        }
                    }
                },
                auto_select: false,
                cancel_on_tap_outside: true
            });
            googleAuthInitialized = true;
        }
    } catch (err) {
        console.warn('Google Identity initialization notice:', err);
    }
}

/**
 * Render the official Google Sign-in button into a container element if present
 */
export async function renderGoogleButton(containerId: string, onSuccess: (user: any) => void): Promise<boolean> {
    try {
        const google = await ensureGoogleScriptLoaded();
        const container = document.getElementById(containerId);
        if (!google?.accounts?.id || !container) return false;

        await initGoogleAuth(onSuccess);
        google.accounts.id.renderButton(container, {
            theme: 'filled_black',
            size: 'large',
            shape: 'pill',
            width: 320,
            text: 'continue_with'
        });
        return true;
    } catch {
        return false;
    }
}

/**
 * Direct Google OAuth 2.0 Token prompt via GIS Token Client
 */
export function signInWithGoogleDirect(): Promise<any> {
    return new Promise(async (resolve, reject) => {
        try {
            await ensureGoogleScriptLoaded();
            const google = (window as any).google;
            if (!google?.accounts?.oauth2) {
                return reject(new Error('Google Identity Services is not loaded. Please refresh or check connection.'));
            }

            const currentOrigin = window.location.origin;

            const client = google.accounts.oauth2.initTokenClient({
                client_id: GOOGLE_CLIENT_ID,
                scope: 'email profile openid',
                error_callback: (err: any) => {
                    const desc = err?.message || err?.error_description || JSON.stringify(err);
                    if (desc.includes('origin') || desc.includes('mismatch')) {
                        reject(new Error(`Origin not allowed: Please add "${currentOrigin}" to Authorized JavaScript Origins in Google Cloud Console for Client ID.`));
                    } else {
                        reject(new Error(desc || 'Google authentication encountered an error.'));
                    }
                },
                callback: async (tokenResponse: any) => {
                    if (tokenResponse.error) {
                        const errCode = tokenResponse.error;
                        if (errCode === 'popup_closed_by_user' || errCode === 'access_denied') {
                            const cancelledErr: any = new Error('Sign-in cancelled. Please complete sign-in in the Google popup window.');
                            cancelledErr.code = errCode;
                            reject(cancelledErr);
                            return;
                        }
                        if (errCode.includes('origin') || errCode === 'idpiframe_initialization_failed') {
                            reject(new Error(`Origin mismatch: Please add "${currentOrigin}" to Authorized JavaScript Origins in Google Cloud Console for Client ID ${GOOGLE_CLIENT_ID}.`));
                            return;
                        }
                        reject(new Error(tokenResponse.error_description || tokenResponse.error));
                        return;
                    }
                    if (tokenResponse.access_token) {
                        try {
                            const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                                headers: { Authorization: `Bearer ${tokenResponse.access_token}` }
                            });
                            if (!res.ok) {
                                throw new Error(`Google UserInfo returned HTTP ${res.status}`);
                            }
                            const info = await res.json();
                            const profile = buildGoogleProfile(info);
                            const synced = await syncUserProfile(profile);
                            resolve(synced);
                        } catch (fetchErr: any) {
                            reject(new Error('Unable to retrieve profile from Google: ' + fetchErr.message));
                        }
                    }
                }
            });

            client.requestAccessToken({ prompt: 'select_account' });
        } catch (err: any) {
            reject(err);
        }
    });
}

/**
 * Fallback: Full-page OAuth redirect (works 100% when popups or third-party cookies are restricted)
 */
export function signInWithGoogleRedirectFlow(): void {
    if (typeof window === 'undefined') return;
    const state = generateOAuthState();
    try {
        sessionStorage.setItem(OAUTH_STATE_KEY, state);
    } catch {}
    const redirectUri = window.location.origin + window.location.pathname;
    const params = new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        redirect_uri: redirectUri,
        response_type: 'token',
        scope: 'email profile openid',
        state,
        prompt: 'select_account',
        include_granted_scopes: 'true'
    });
    window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

/**
 * Checks for OAuth 2.0 access_token in the URL fragment (#access_token=...) after a redirect flow
 */
export async function checkGoogleRedirectHash(): Promise<any> {
    if (typeof window === 'undefined') return null;
    const hash = window.location.hash;
    if (!hash || (!hash.includes('access_token=') && !hash.includes('error='))) return null;

    try {
        const params = new URLSearchParams(hash.substring(1));
        // Always clean the hash from the browser URL so tokens/errors never persist in history
        history.replaceState(null, '', window.location.pathname + window.location.search);

        const oauthError = params.get('error');
        if (oauthError) {
            sessionStorage.removeItem(OAUTH_STATE_KEY);
            return null;
        }

        const expectedState = sessionStorage.getItem(OAUTH_STATE_KEY);
        const returnedState = params.get('state');
        sessionStorage.removeItem(OAUTH_STATE_KEY);
        if (!expectedState || !returnedState || expectedState !== returnedState) {
            console.warn('OAuth state mismatch; ignoring redirect token.');
            return null;
        }

        const accessToken = params.get('access_token');
        if (!accessToken) return null;

        const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` }
        });
        if (!res.ok) return null;
        const info = await res.json();
        const profile = buildGoogleProfile(info);
        return await syncUserProfile(profile);
    } catch (e) {
        console.warn('OAuth redirect hash processing notice:', e);
        return null;
    }
}

/**
 * Unified Google Sign-in:
 * - Uses Direct Google Identity Services with Google Client ID for any Google account.
 * - Does not redirect if the user intentionally cancelled the popup.
 * - Falls back to Google OAuth redirect (or Supabase OAuth) only when popup/GIS is blocked.
 */
export async function performGoogleSignIn(): Promise<any> {
    try {
        return await signInWithGoogleDirect();
    } catch (err: any) {
        if (err?.code === 'popup_closed_by_user' || err?.code === 'access_denied') {
            throw err;
        }
        const msg = String(err?.message || '');
        if (msg.includes('Origin') || msg.includes('origin')) {
            throw err;
        }
        console.warn('Direct Google Sign-In popup unavailable, trying OAuth redirect:', msg);
        try {
            await supabaseSignInWithGoogle();
        } catch {
            signInWithGoogleRedirectFlow();
        }
        return null;
    }
}
