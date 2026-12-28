/** Non-breaking spaces inside short brackets and around percentages, so a line never ends in the middle of them. */
export const keepTogether = (text: string) =>
  text
    .replace(/\([^()]{1,24}\)/g, (part) => part.replaceAll(' ', '\u00a0'))
    .replace(/(\d%) (ב-\d)/g, '$1\u00a0$2')
    .replace(/ של (\d)/g, ' של\u00a0$1')

/** Every sentence on its own line. A very short one stays with the next. For text shown with whitespace-pre-line. */
export const sentencePerLine = (text: string) => keepTogether(text.replace(/([^.\n]{12,}\.) /g, '$1\n'))
