// A tournament's image is twice as wide as tall, as the sidebar and the cards show it.

export const IMAGE_WIDTH = 1280;
/** The largest file the server takes. One of the size above is far smaller. */
export const IMAGE_MAX_BYTES = 1_000_000;

/** The largest part of a picture that is twice as wide as tall, from its middle, and the size to draw it. */
export function cropTo2by1(width: number, height: number) {
  const w = Math.min(width, height * 2);
  const h = w / 2;
  const drawn = Math.min(IMAGE_WIDTH, Math.round(w));
  return { x: (width - w) / 2, y: (height - h) / 2, w, h, width: drawn, height: Math.round(drawn / 2) };
}

/**
 * Crops and shrinks a picture someone chose, and gives it as a JPEG in base64. Drawing it
 * again also leaves out what a phone writes into its photos, such as where they were taken.
 */
export async function prepareImage(file: File): Promise<string> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("That picture couldn’t be read. Try a JPEG or PNG.");
  });
  const crop = cropTo2by1(picture.width, picture.height);
  const canvas = document.createElement("canvas");
  canvas.width = crop.width;
  canvas.height = crop.height;
  const context = canvas.getContext("2d")!;
  // A see-through PNG would come out black.
  context.fillStyle = "white";
  context.fillRect(0, 0, crop.width, crop.height);
  context.drawImage(picture, crop.x, crop.y, crop.w, crop.h, 0, 0, crop.width, crop.height);
  picture.close();
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1]!;
}
