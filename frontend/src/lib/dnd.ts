/**
 * 拖放 / 粘贴取文件的纯函数，方便单测。
 *
 * 浏览器只会把「真正的文件」放进 dataTransfer.files：
 * 从资源管理器、微信、QQ、截图工具拖进来的都在这里；
 * 但从网页上直接拖一张图片进来时，浏览器给的是 URL 而不是文件，
 * 那种情况拿不到，会回落到 null。
 */

export function firstDroppedFile(
  transfer: { files?: ArrayLike<File> | null } | null | undefined,
): File | null {
  const files = transfer?.files;
  if (!files || files.length === 0) return null;
  return files[0] ?? null;
}

export interface ClipboardLikeItem {
  kind: string;
  type: string;
  getAsFile?: () => File | null;
}

export function pastedImageFile(
  items: ArrayLike<ClipboardLikeItem> | null | undefined,
): File | null {
  if (!items) return null;
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    if (item?.kind === "file" && item.type.startsWith("image/")) {
      const file = item.getAsFile?.();
      if (file) return file;
    }
  }
  return null;
}
