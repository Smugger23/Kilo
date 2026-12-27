export async function compressMachinePhoto(file, maxEdge = 800, quality = 0.75) {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file.');
  }

  let bitmap = null;
  let width = 0;
  let height = 0;

  if (typeof createImageBitmap === 'function') {
    bitmap = await createImageBitmap(file);
    width = bitmap.width;
    height = bitmap.height;
  } else {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.readAsDataURL(file);
    });
    bitmap = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not decode image.'));
      img.src = dataUrl;
    });
    width = bitmap.naturalWidth || bitmap.width;
    height = bitmap.naturalHeight || bitmap.height;
  }

  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);

  if (bitmap && typeof bitmap.close === 'function') {
    bitmap.close();
  }

  let result = canvas.toDataURL('image/webp', quality);
  if (!result.startsWith('data:image/webp')) {
    result = canvas.toDataURL('image/jpeg', quality);
  }
  return result;
}
