const fallback = () => {
  const template = document.getElementById('fallback');
  if (template) document.body.replaceChildren(template.content.cloneNode(true));
};
const deadline = setTimeout(fallback, 14000);
import('./game.js').then(module => module.start()).catch(fallback).finally(() => clearTimeout(deadline));
