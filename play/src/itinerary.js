import {GAME} from './game-config.js';
import {makeGetJSON} from './net.js';
import {nextDeparture} from './mods/lib/departure.js';
import {flightOf,scheduleConfig,destinationState} from './schedule.js';

// Start with precisely the next scheduled run, even if the preceding one
// is still boarding. Resolve it again at dispatch after a pause or rollover.
export function itinerary(departures,destinations,mode) {
  const config=scheduleConfig(departures);
  const state=destinationState(destinations,mode,GAME.fallbackMode);
  if(!state) throw new Error('Missing route data');
  return {
    config, state,
    at(ms) {
      const run=nextDeparture(ms,config);
      if(!run) throw new Error('No scheduled flight');
      return flightOf(run,config,state);
    }
  };
}
export async function readBoard() {
  const get=makeGetJSON((url,init)=>fetch(url,{...init,credentials:'omit',mode:'same-origin',redirect:'error'}),location.href,4000);
  const [dep,dest,mode]=await Promise.all([get('./config/mods/departures.json'),get('./config/mods/destinations.json'),get(GAME.modeUrl)]);
  return itinerary(dep,dest,mode);
}
