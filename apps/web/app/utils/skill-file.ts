/** Reads a SKILL.md: "name" and "description" between --- lines, then the instructions. Files without that header still work. */
export const parseSkill = (text: string, filename: string): { name: string; description: string; content: string } => {
  const [, header = "", body = text] = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/.exec(text) ?? [];
  const fields: Record<string, string> = {};
  let key = "";
  for (const line of header.split(/\r?\n/)) {
    const [, found, value = ""] = /^([\w-]+):\s*(.*)$/.exec(line) ?? [];
    if (found) {
      key = found;
      // ">" and "|" only announce that the text follows on the next lines.
      fields[key] = /^[>|][+-]?$/.test(value) ? "" : value.replace(/^(["'])(.*)\1$/, "$2");
    } else if (key && /^\s+\S/.test(line)) fields[key] = `${fields[key]} ${line.trim()}`.trim();
  }
  return { name: (fields.name || filename.replace(/\.[^.]+$/, "")).slice(0, 80), description: (fields.description ?? "").slice(0, 500), content: body.trim() };
};
