import { describe, expect, it } from "vitest";

import { firstDroppedFile, pastedImageFile } from "./dnd";

const png = () => new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" });

describe("拖放取文件", () => {
  it("取第一个拖进来的文件", () => {
    const file = png();
    expect(firstDroppedFile({ files: [file] })).toBe(file);
  });

  it("多个文件只取第一个", () => {
    const first = png();
    const second = new File(["b"], "b.pdf", { type: "application/pdf" });
    expect(firstDroppedFile({ files: [first, second] })).toBe(first);
  });

  it("没拖东西或拖的是 URL 时返回 null", () => {
    expect(firstDroppedFile(null)).toBeNull();
    expect(firstDroppedFile({})).toBeNull();
    expect(firstDroppedFile({ files: [] })).toBeNull();
  });
});

describe("粘贴取图片", () => {
  it("从剪贴板里挑出图片", () => {
    const file = png();
    const items = [
      { kind: "string", type: "text/plain" },
      { kind: "file", type: "image/png", getAsFile: () => file },
    ];
    expect(pastedImageFile(items)).toBe(file);
  });

  it("只有文字时返回 null", () => {
    expect(pastedImageFile([{ kind: "string", type: "text/plain" }])).toBeNull();
    expect(pastedImageFile(null)).toBeNull();
  });

  it("图片项拿不到文件时也返回 null", () => {
    expect(
      pastedImageFile([{ kind: "file", type: "image/png", getAsFile: () => null }]),
    ).toBeNull();
  });
});
