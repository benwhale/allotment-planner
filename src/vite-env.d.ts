interface ImportMetaEnv {
  readonly VITE_PREVIEW?: string;
  readonly VITE_DB_NAMESPACE?: string;
}

/** The build's date and commit, set in vite.config.ts. */
declare const __APP_VERSION__: string;
