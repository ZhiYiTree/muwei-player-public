import jellyBlue from "./poster-fallbacks/jelly-blue.png";
import jellyAmber from "./poster-fallbacks/jelly-amber.png";
import jellyRose from "./poster-fallbacks/jelly-rose.png";
import jellyGreen from "./poster-fallbacks/jelly-green.png";
import jellyViolet from "./poster-fallbacks/jelly-violet.png";
import lotusSunset from "./poster-fallbacks/lotus-sunset.png";
import gardenCity from "./poster-fallbacks/garden-city.png";
import rainLotus from "./poster-fallbacks/rain-lotus.png";
import mountainCity from "./poster-fallbacks/mountain-city.png";
import campusDawn from "./poster-fallbacks/campus-dawn.png";
import cloudPalace from "./poster-fallbacks/cloud-palace.png";
import lanternNight from "./poster-fallbacks/lantern-night.png";

const posterFallbacks = [
  jellyBlue,
  jellyAmber,
  jellyRose,
  jellyGreen,
  jellyViolet,
  lotusSunset,
  gardenCity,
  rainLotus,
  mountainCity,
  campusDawn,
  cloudPalace,
  lanternNight,
];

export function pickPosterFallback(seed: string) {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return posterFallbacks[Math.abs(hash) % posterFallbacks.length];
}
