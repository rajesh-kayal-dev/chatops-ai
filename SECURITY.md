# Security Policy

## Supported Versions

ChatOps is currently version `0.1.0`. Security fixes are applied to the latest code in the default branch of this repository.

## Reporting a Vulnerability

Please report security issues privately to:

[rajeshkayal33@gmail.com](mailto:rajeshkayal33@gmail.com?subject=%5BSECURITY%5D%20ChatOps)

Use a clear subject such as `[SECURITY] ChatOps`. Include:

- A short description of the issue and its impact
- Steps to reproduce or a proof of concept
- Affected files, endpoints, or versions
- Any conditions needed to trigger the issue
- A safe way to contact you

Please do not open a public GitHub issue for a vulnerability. I aim to reply within **3 business days**.

## Scope

This policy covers the application code and configuration in this repository. It does not cover third-party services such as Google, Gemini, Tavily, TMDB, Duffel, or Cloudinary. Report issues in those services to their providers.

A local development setup uses sample values and a local PostgreSQL container. A production deployment must replace those values, including `APP_SECRET_KEY`, `OAUTH_ENCRYPTION_KEY`, database credentials, and API keys.

## Disclosure

Please allow reasonable time to investigate and fix the issue before sharing it publicly. Do not access other users' data, disrupt services, or test against deployments you do not own or have permission to test.

## Security Notes

- Auth endpoints are rate limited.
- Protected routes validate a JWT and check that the user still exists and is active.
- Passwords are hashed with `bcryptjs`.
- OAuth tokens and custom provider keys are encrypted with AES-256-GCM. Use a unique `OAUTH_ENCRYPTION_KEY` in production.
- Workspace API keys are stored as SHA-256 hashes. Plaintext secrets are shown only once.
