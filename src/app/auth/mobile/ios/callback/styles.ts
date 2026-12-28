import regular from '@fontsource/roboto/files/roboto-latin-400-normal.woff2?inline';
import medium from '@fontsource/roboto/files/roboto-latin-500-normal.woff2?inline';
import bold from '@fontsource/roboto/files/roboto-latin-700-normal.woff2?inline';
import globals from '@/styles/globals.css?inline';

export const stylesheet = `
  ${globals}
  @font-face { font-family: Roboto; font-weight: 400; src: url(${regular}) }
  @font-face { font-family: Roboto; font-weight: 500; src: url(${medium}) }
  @font-face { font-family: Roboto; font-weight: 700; src: url(${bold}) }
  body { font-family: Roboto, sans-serif }
`;
