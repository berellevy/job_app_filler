declare namespace NodeJS {
  interface ProcessEnv {
    CONTENT_SCRIPT_URL: string;
  }
}

declare const process: {
  env: NodeJS.ProcessEnv;
};
