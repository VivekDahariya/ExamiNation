import { notesOn } from "./notes.js";

/*
 * Draw one region of a page, optionally without some of its ink.
 *
 * pdf.js may merge operations when it draws, so positions in the list that
 * readPage saw cannot be reused here. Text and path operations are matched by
 * their running count and checked against their content, images against their
 * pixel size (names differ between the two lists). If anything does not match exactly it is drawn: a stray mark is better
 * than missing content.
 */
export const imageSize = args => (typeof args[0] === "object" ? `${args[0]?.width}x${args[0]?.height}` : `${args[1]}x${args[2]}`);

export async function drawRegion(page, OPS, box, scale, { skipText = null, skipPath = null, skipImage = null } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil((box.x1 - box.x0) * scale);
  canvas.height = Math.ceil((box.y1 - box.y0) * scale);
  const kinds = [], notes = await notesOn(page);
  let inNote = false;
  let texts = 0, paths = 0, images = 0, list = null, task = null;
  const kindOf = i => {
    list ??= task?._internalRenderTask?.operatorList ?? null;
    if (!list) return null;
    for (let k = kinds.length; k <= i; k++) {
      const fn = list.fnArray[k];
      if (fn === OPS.beginAnnotation) inNote = notes.has(list.argsArray[k][0]); else if (fn === OPS.endAnnotation) inNote = false;
      const kind = fn === OPS.showText ? ["text", texts++] : fn === OPS.constructPath ? ["path", paths++] : fn === OPS.paintImageXObject || fn === OPS.paintImageMaskXObject ? ["image", images++] : null;
      kinds.push(kind && inNote ? ["note"] : kind);
    }
    return kinds[i];
  };
  task = page.render({
    canvas, background: "#ffffff",
    viewport: page.getViewport({ scale, rotation: 0, offsetX: -box.x0 * scale, offsetY: -box.y0 * scale }),
    operationsFilter: i => {
      const kind = kindOf(i);
      if (!kind) return true;
      const [type, key] = kind, args = list.argsArray[i];
      if (type === "note") return false;
      if (type === "text") return !skipText?.(key, args[0]?.length ?? 0);
      if (type === "path") return !(args[0] !== OPS.endPath && skipPath?.(key, args[2]));
      return !skipImage?.(key, imageSize(args));
    },
  });
  await task.promise;
  return canvas;
}
