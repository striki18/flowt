export type Section = { page: number; title: string };
export type Highlight = { page: number; start: number; end: number; note: string };
export function paginate(source: string) {
  const content: string[] = [],
    sections: Section[] = [];
  let chunk = "";
  function flush() {
    if (chunk) content.push(chunk);
    chunk = "";
  }
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const pdf = /^Page \d+$/.test(line);
    const heading =
      /^(?:#{1,6}\s+|(?:chapter|part|section|book)\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b)/i.test(
        line,
      );
    if (pdf || (heading && line.length < 160)) {
      flush();
      const label = line.replace(/^#+\s*/, "");
      if (sections.at(-1)?.page === content.length) sections.pop();
      sections.push({ page: content.length, title: label });
      if (pdf) continue;
    }
    for (const word of line.replace(/^#+\s*/, "").split(/\s+/)) {
      if (chunk.length >= 320 || (chunk.length >= 160 && /[.!?]$/.test(chunk))) flush();
      chunk += (chunk ? " " : "") + word;
    }
  }
  flush();
  return { content, sections: sections.filter((s) => s.page < content.length) };
}
