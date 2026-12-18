// Sin tildes ni mayúsculas: "José" y "jose" son iguales
export const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// La IA a veces responde con markdown aunque se le pida texto plano, y los archivos importados vienen en markdown:
// se lo saca antes de guardarlo
export function sinMarkdown(texto: string) {
  return texto
    .replace(/^#+\s*/gm, '')
    .replace(/^\s*\*\s+/gm, '- ')
    .replace(/\*\*|__|`/g, '')
    .trim();
}
