/// <reference types="vite/client" />

// Runtime config written by public/env-config.js (generated from its template by the Docker entrypoint).
interface MisuseMarketEnv {
  DOMAIN_URL?: string;
  API_URL?: string;
}

interface Window {
  __ENV__?: MisuseMarketEnv;
}
