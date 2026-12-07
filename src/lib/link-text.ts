// A message may mark its link text with [[double brackets]]: "If it changed, [[update it in Settings]]."
// The sentence stays one translatable message (Hindi word order differs), and the screen turns the
// marked part into a link. One link per message.

export type LinkTextPart = { text: string; link: boolean };

export function splitLinkText(message: string): LinkTextPart[] {
  const match = /\[\[(.+?)\]\]/.exec(message);
  if (!match) return [{ text: message, link: false }];
  const parts: LinkTextPart[] = [];
  const before = message.slice(0, match.index);
  const after = message.slice(match.index + match[0].length);
  if (before) parts.push({ text: before, link: false });
  parts.push({ text: match[1], link: true });
  if (after) parts.push({ text: after, link: false });
  return parts;
}
