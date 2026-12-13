export type SmartCareAppEnvironment = 'development' | 'test' | 'pilot' | 'production';

export interface FirebaseClientConfigShape {
  projectId?: string;
  appId?: string;
  apiKey?: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

export interface ClientEnvValidationResult {
  valid: boolean;
  environment: SmartCareAppEnvironment;
  demoSandboxEnabled: boolean;
  r2EndpointConfigured: boolean;
  r2EndpointUrl: string;
  errors: string[];
  warnings: string[];
}

const FORBIDDEN_CLIENT_SECRET_PATTERN =
  /^VITE_.*(SECRET|PRIVATE_KEY|ACCESS_KEY|ACCESS_TOKEN|REFRESH_TOKEN|PASSWORD|SERVICE_ACCOUNT|CLOUDFLARE_API_TOKEN|STRIPE_SECRET)/i;

const PLACEHOLDER_PROJECT_IDS = new Set([
  '',
  'remixed-project-id',
  'your-project-id',
  'example-project-id',
]);

export function validateFirebaseAppletConfig(config: FirebaseClientConfigShape | null | undefined): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!config || typeof config !== 'object') {
    return {
      valid: false,
      errors: ['Missing firebase-applet-config.json object.'],
    };
  }

  const projectId = (config.projectId || '').trim();
  const apiKey = (config.apiKey || '').trim();
  const appId = (config.appId || '').trim();
  const authDomain = (config.authDomain || '').trim();
  const firestoreDatabaseId = (config.firestoreDatabaseId || '').trim();

  if (PLACEHOLDER_PROJECT_IDS.has(projectId)) {
    errors.push(
      'firebase-applet-config.json is missing a valid projectId (placeholder values are not allowed).'
    );
  }
  if (!apiKey) {
    errors.push('firebase-applet-config.json is missing apiKey.');
  }
  if (!appId) {
    errors.push('firebase-applet-config.json is missing appId.');
  }
  if (!authDomain) {
    errors.push('firebase-applet-config.json is missing authDomain.');
  }
  if (!firestoreDatabaseId) {
    errors.push(
      'firebase-applet-config.json is missing firestoreDatabaseId (required for getFirestore(app, firestoreDatabaseId)).'
    );
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function validateR2PresignEndpointUrl(rawUrl: string | undefined): {
  configured: boolean;
  valid: boolean;
  normalizedUrl: string;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return { configured: false, valid: true, normalizedUrl: '' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      configured: true,
      valid: false,
      normalizedUrl: trimmed,
      error: 'VITE_R2_PRESIGN_ENDPOINT is not a valid URL.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      configured: true,
      valid: false,
      normalizedUrl: trimmed,
      error: 'VITE_R2_PRESIGN_ENDPOINT must not embed credentials.',
    };
  }

  const isLocalHost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalHost)) {
    return {
      configured: true,
      valid: false,
      normalizedUrl: trimmed,
      error: 'VITE_R2_PRESIGN_ENDPOINT must use HTTPS (http:// is permitted only for localhost/127.0.0.1).',
    };
  }

  if (parsed.search || parsed.hash) {
    return {
      configured: true,
      valid: false,
      normalizedUrl: trimmed,
      error: 'VITE_R2_PRESIGN_ENDPOINT base URL must not contain query strings or URL fragments.',
    };
  }

  if (/\.r2\.dev$/i.test(parsed.hostname)) {
    return {
      configured: true,
      valid: false,
      normalizedUrl: trimmed,
      error:
        'VITE_R2_PRESIGN_ENDPOINT cannot point to a public *.r2.dev bucket domain; configure a private authenticated Worker signer instead.',
    };
  }

  return {
    configured: true,
    valid: true,
    normalizedUrl: trimmed,
  };
}

export function assertNoServerSecretsInClientEnv(
  envMap: Record<string, unknown>
): string[] {
  const violations: string[] = [];
  for (const [key, value] of Object.entries(envMap)) {
    if (!key.startsWith('VITE_')) continue;
    if (FORBIDDEN_CLIENT_SECRET_PATTERN.test(key) && String(value ?? '').trim() !== '') {
      violations.push(
        `Private secret variable "${key}" must never be prefixed with VITE_ or exposed in client bundles.`
      );
    }
  }
  return violations;
}

export function resolveSmartCareEnvironment(
  rawAppEnv?: string
): { environment: SmartCareAppEnvironment; valid: boolean } {
  const normalized = (rawAppEnv || '').trim().toLowerCase();
  if (!normalized) {
    return { environment: 'development', valid: true };
  }
  if (
    normalized === 'development' ||
    normalized === 'test' ||
    normalized === 'pilot' ||
    normalized === 'production'
  ) {
    return { environment: normalized, valid: true };
  }
  return { environment: 'development', valid: false };
}

export function validateClientEnvironmentConfig(
  envOverride?: Record<string, string | undefined>,
  firebaseConfigOverride?: FirebaseClientConfigShape | null
): ClientEnvValidationResult {
  const envMap: Record<string, string | undefined> =
    envOverride ??
    ((import.meta as unknown as { env?: Record<string, string | undefined> }).env || {});

  const errors: string[] = [];
  const warnings: string[] = [];

  if (firebaseConfigOverride !== undefined) {
    const fbCheck = validateFirebaseAppletConfig(firebaseConfigOverride);
    errors.push(...fbCheck.errors);
  }

  const envResolved = resolveSmartCareEnvironment(envMap.VITE_APP_ENV);
  if (!envResolved.valid) {
    errors.push(
      `Invalid VITE_APP_ENV value "${envMap.VITE_APP_ENV}". Expected one of: development, test, pilot, production.`
    );
  }

  const demoSandboxEnabled = envMap.VITE_DISABLE_DEMO_SANDBOX !== 'true';
  if (
    (envResolved.environment === 'pilot' || envResolved.environment === 'production') &&
    demoSandboxEnabled
  ) {
    errors.push(
      `Security policy violation: VITE_DISABLE_DEMO_SANDBOX must be set to "true" when VITE_APP_ENV=${envResolved.environment}.`
    );
  }

  const r2Check = validateR2PresignEndpointUrl(envMap.VITE_R2_PRESIGN_ENDPOINT);
  if (!r2Check.valid && r2Check.error) {
    errors.push(r2Check.error);
  }
  if (!r2Check.configured) {
    warnings.push(
      'VITE_R2_PRESIGN_ENDPOINT is empty: private medical document attachments run in metadata-only fail-closed mode until a Cloudflare R2 Worker signer is deployed.'
    );
  }

  errors.push(...assertNoServerSecretsInClientEnv(envMap));

  return {
    valid: errors.length === 0,
    environment: envResolved.environment,
    demoSandboxEnabled,
    r2EndpointConfigured: r2Check.configured && r2Check.valid,
    r2EndpointUrl: r2Check.normalizedUrl,
    errors,
    warnings,
  };
}
