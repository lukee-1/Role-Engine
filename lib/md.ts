const esc = (s: string) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Escapes first, so model output can never inject markup. */
export function md(src: string): string {
  const lines = String(src || "").split("\n");
  let out = "", list: string | null = null, quote = false;
  const inline = (s: string) => esc(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  const closeList = () => { if (list) { out += `</${list}>`; list = null; } };
  const closeQuote = () => { if (quote) { out += "</blockquote>"; quote = false; } };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    if (!line.trim()) { closeList(); closeQuote(); continue; }
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) {
      closeList(); closeQuote();
      const lv = Math.min(m[1].length, 3);
      out += `<h${lv}>${inline(m[2])}</h${lv}>`; continue;
    }
    if (/^(---|___|\*\*\*)\s*$/.test(line)) { closeList(); closeQuote(); out += "<hr>"; continue; }
    if ((m = line.match(/^>\s?(.*)$/))) {
      closeList();
      if (!quote) { out += "<blockquote>"; quote = true; }
      out += `<p>${inline(m[1])}</p>`; continue;
    }
    closeQuote();
    if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) {
      if (list !== "ul") { closeList(); out += "<ul>"; list = "ul"; }
      out += `<li>${inline(m[1])}</li>`; continue;
    }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      if (list !== "ol") { closeList(); out += "<ol>"; list = "ol"; }
      out += `<li>${inline(m[1])}</li>`; continue;
    }
    closeList();
    out += `<p>${inline(line)}</p>`;
  }
  closeList(); closeQuote();
  return out;
}
