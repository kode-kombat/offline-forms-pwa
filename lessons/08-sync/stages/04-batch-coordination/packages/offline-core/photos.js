const MIB = 1024 * 1024;
export const photoLimits = {
  count: 4,
  each: 2 * MIB,
  total: 6 * MIB,
  pixels: 12000000
};

function mediaType(bytes) {
  const b = new Uint8Array(bytes);
  if (b.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v))
    return 'image/png';
  if (b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255)
    return 'image/jpeg';
  if (
    b.length >= 12 &&
    String.fromCharCode(...b.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...b.slice(8, 12)) === 'WEBP'
  )
    return 'image/webp';
  throw Error(
    'Choose a valid JPEG, PNG or WebP image; renamed or unsupported files are not accepted.'
  );
}

async function dimensions(blob) {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    try {
      return { width: bitmap.width, height: bitmap.height };
    } finally {
      bitmap.close();
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function preparePhotos(files, existing) {
  const chosen = [...files];
  if (!chosen.length) return [];
  if (chosen.length + existing.length > photoLimits.count)
    throw Error('Attach at most four photos. Remove one before choosing more.');
  if (chosen.some((file) => !file.size || file.size > photoLimits.each))
    throw Error('Each photo must be nonempty and at most 2 MiB.');
  if (
    existing.reduce((sum, p) => sum + p.bytes.byteLength, 0) +
      chosen.reduce((sum, p) => sum + p.size, 0) >
    photoLimits.total
  )
    throw Error('Keep all attached photos within 6 MiB total.');
  // Stage the complete selection before changing the draft. One bad file must not
  // leave a partly accepted selection with a misleading successful-save state.
  return Promise.all(
    chosen.map(async (file) => {
      const bytes = await file.arrayBuffer(),
        type = mediaType(bytes);
      if (file.type && file.type !== type)
        throw Error('The selected image type does not match its file bytes.');
      let size;
      try {
        size = await dimensions(new Blob([bytes], { type }));
      } catch {
        throw Error(
          'The selected image cannot be decoded. Choose a valid JPEG, PNG or WebP.'
        );
      }
      if (!size.width || !size.height || size.width * size.height > photoLimits.pixels)
        throw Error(
          'Choose images up to 12 megapixels. Resize larger images before attaching.'
        );
      return { id: crypto.randomUUID(), name: file.name, type, bytes, ...size };
    })
  );
}
