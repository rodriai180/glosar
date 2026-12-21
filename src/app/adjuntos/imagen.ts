import { Injectable } from '@angular/core';

export const LADO_MAXIMO = 1600;

// Medidas con el lado mayor en 1600 px como máximo, sin agrandar
export function medidas(ancho: number, alto: number, maximo = LADO_MAXIMO) {
  const escala = Math.min(1, maximo / Math.max(ancho, alto));
  return { ancho: Math.round(ancho * escala), alto: Math.round(alto * escala) };
}

export interface Rectangulo {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

// Fotos en el navegador, con canvas y sin librerías. Es un servicio para poder reemplazarlo en los tests (jsdom no dibuja)
@Injectable({ providedIn: 'root' })
export class Imagenes {
  // La foto con el lado mayor en 1600 px
  async reducir(archivo: Blob) {
    const imagen = await createImageBitmap(archivo);
    const { ancho, alto } = medidas(imagen.width, imagen.height);
    const canvas = Object.assign(document.createElement('canvas'), { width: ancho, height: alto });
    canvas.getContext('2d')!.drawImage(imagen, 0, 0, ancho, alto);
    imagen.close();
    return canvas;
  }

  // La foto con las zonas tapadas en negro, en JPEG: lo único que se guarda y se manda a la IA
  tapada(canvas: HTMLCanvasElement, zonas: Rectangulo[]) {
    const copia = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
    const contexto = copia.getContext('2d')!;
    contexto.drawImage(canvas, 0, 0);
    contexto.fillStyle = '#000';
    for (const { x, y, ancho, alto } of zonas) contexto.fillRect(x, y, ancho, alto);
    return new Promise<Blob>((resolve) => copia.toBlob((blob) => resolve(blob!), 'image/jpeg', 0.8));
  }
}
