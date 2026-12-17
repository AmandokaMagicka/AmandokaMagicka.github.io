import { Injectable } from '@angular/core';

const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 850 * 1024;

@Injectable({ providedIn: 'root' })
export class AuthoringImageService {
  async prepare(file: File, maxDimension = 2000): Promise<string> {
    if (!file.type.startsWith('image/') || file.size > MAX_SOURCE_BYTES) {
      throw new Error('Escolha uma imagem de até 12 MB.');
    }
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) throw new Error('Não foi possível abrir essa imagem.');
    try {
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('O navegador não disponibilizou o processamento de imagens.');
      context.fillStyle = '#17131a';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.84, 0.72, 0.6, 0.48]) {
        const blob = await canvasBlob(canvas, quality);
        if (blob.size <= MAX_OUTPUT_BYTES) return await blobDataUrl(blob);
      }
      throw new Error('A imagem ainda está grande demais depois da otimização. Use uma imagem menor.');
    } finally { bitmap.close(); }
  }
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Falha ao otimizar a imagem.')), 'image/webp', quality));
}

function blobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Falha ao carregar a imagem.'));
    reader.onerror = () => reject(new Error('Falha ao carregar a imagem.'));
    reader.readAsDataURL(blob);
  });
}
