// Pure estimate of a castle's defending army power. No SpacetimeDB imports.
//
// The base power per castle size is configured by hand (in millions). It is the
// army at 100% strength. The territory multiplier is a placeholder model and should
// be tuned against observed numbers. Keep all tuning in this file.

// Territory a faction holds where the multiplier is exactly 1.
export const REFERENCE_TERRITORY = 33;

// Exponent of the power-law territory model. 1 means the defending army is inversely
// proportional to the number of castles held.
export const TERRITORY_ELASTICITY = 1;

// Scales base power by territory held. Fewer castles means a larger defending army,
// so the multiplier is above 1 for factions holding less than REFERENCE_TERRITORY.
export function territoryMultiplier(territoryCount: number): number {
  const count = Math.max(1, territoryCount);
  return Math.pow(REFERENCE_TERRITORY / count, TERRITORY_ELASTICITY);
}

// `relativeStrength` is the API fraction (1 = 100%). The result is in millions.
export function estimateArmyPowerMillions(input: {
  basePowerMillions: number;
  relativeStrength: number;
  territoryCount: number;
}): number {
  return input.basePowerMillions * territoryMultiplier(input.territoryCount) * input.relativeStrength;
}
