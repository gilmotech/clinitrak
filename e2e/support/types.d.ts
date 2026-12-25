declare module 'pdf-parse/lib/pdf-parse.js' {
  /** Extraction de texte d'un PDF (version sans le mode debug de l'index du paquet). */
  function pdfParse(data: Buffer): Promise<{ text: string; numpages: number }>;
  export = pdfParse;
}
