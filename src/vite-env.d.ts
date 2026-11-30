/// <reference types="vite/client" />

declare module "*.mjs?raw" {
  const content: string;
  export default content;
}

declare module "pdfjs-dist/legacy/build/pdf.min.mjs";
declare module "pdfjs-dist/legacy/build/pdf.worker.min.mjs";

declare module "utif2" {
  const UTIF: any;
  export default UTIF;
}
