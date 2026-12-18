/// <reference types="vite/client" />

import "i18next";
import english from "./locales/en.json";

declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "translation";
    resources: {
      translation: typeof english;
    };
  }
}
