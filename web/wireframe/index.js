// The wireframe renderer both the screen editor and Play draw screens with. A page module of its own, below both,
// so neither imports the other. Its stylesheet, wireframe.css, is linked from index.html.
export { fitScale } from './scale.js';
export { RENDERERS, describeElement, describeScreen, cssOf, toDom, renderElement, renderScreen } from './render.js';
