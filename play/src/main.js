import {showBootError} from './boot-error.js';

import('./game.js').catch(err => {
  console.error('dock boot failed', err);
  showBootError(document, err, window);
});
