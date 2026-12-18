// Para los tests de PDF: el texto de cada línea dibujada, en orden (el PDF que genera la app no está comprimido)
export async function textoDelPdf(pdf: Blob) {
  const crudo = new TextDecoder('windows-1252').decode(await pdf.arrayBuffer());
  return [...crudo.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\(.)/g, '$1'));
}
