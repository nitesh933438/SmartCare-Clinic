# SMARTCARE CLINIC — PRODUCTION ENVIRONMENT TEMPLATE (.env.production)

```env
# ==============================================================================
# SMARTCARE CLINIC — PRODUCTION ENVIRONMENT TEMPLATE
# Copy this file to .env.production and populate with your production credentials.
# NEVER commit actual API keys, secrets, or service account keys to source control.
# ==============================================================================

# Firebase Production Configuration (Public client keys)
VITE_FIREBASE_API_KEY=your_production_firebase_api_key_here
VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_production_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project_id.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
VITE_FIREBASE_APP_ID=your_firebase_app_id

# Optional Cloudflare R2 / Object Storage Integration
VITE_R2_PUBLIC_BUCKET_URL=https://pub-your-bucket.r2.dev

# Demo Sandbox Mode ('false' for live Firebase production mode)
VITE_ENABLE_DEMO_SANDBOX=false
```
