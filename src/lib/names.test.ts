import { describe, expect, it } from "vitest";
import { displayName, splitFullName } from "./names";

describe("displayName", () => {
  it.each([
    ["Tai Man", "Chan", "Tai Man Chan"],
    ["Ana", "", "Ana"],
    ["", "", ""],
    ["大文", "陳", "陳大文"],
    ["", "陳大文", "陳大文"],
    ["大文 (David)", "陳", "大文 (David) 陳"],
  ])("%j + %j → %j", (firstName, lastName, shown) => expect(displayName({ firstName, lastName })).toBe(shown));
});

describe("splitFullName", () => {
  it.each([
    ["Tai Man Chan", "Tai Man", "Chan"],
    ["Brannick", "Brannick", ""],
    ["陳大文", "", "陳大文"],
    ["陳 大文", "", "陳大文"],
    ["", "", ""],
  ])("%j → %j + %j", (full, firstName, lastName) => expect(splitFullName(full)).toEqual({ firstName, lastName }));
});
