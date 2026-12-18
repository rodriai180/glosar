// Archivos .md importados como texto (import ... with { loader: 'text' }), usados por los tests de importación
declare module '*.md' {
  const contenido: string;
  export default contenido;
}
