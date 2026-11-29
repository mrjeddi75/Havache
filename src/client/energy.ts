/**
 * Heating / cooling "degree-days": for each day, how far the average
 * temperature is below a heating base (18°) or above a cooling base (24°).
 * Summed over the week they give a simple idea of energy demand.
 */
const HEATING_BASE = 18;
const COOLING_BASE = 24;

export type NeedLevel = "none" | "low" | "medium" | "high";

export interface EnergyNeed {
  heating: number;
  cooling: number;
  heatingLevel: NeedLevel;
  coolingLevel: NeedLevel;
  peakHeatingIndex: number;
  peakCoolingIndex: number;
}

function level(value: number, low: number, medium: number): NeedLevel {
  if (value < 3) return "none";
  if (value < low) return "low";
  if (value < medium) return "medium";
  return "high";
}

export function computeEnergyNeed(days: { temperatureMax: number; temperatureMin: number }[]): EnergyNeed {
  let heating = 0;
  let cooling = 0;
  let peakHeating = -1;
  let peakCooling = -1;
  let peakHeatingIndex = 0;
  let peakCoolingIndex = 0;

  days.forEach((d, i) => {
    const mean = (d.temperatureMax + d.temperatureMin) / 2;
    const hdd = Math.max(0, HEATING_BASE - mean);
    const cdd = Math.max(0, mean - COOLING_BASE);
    heating += hdd;
    cooling += cdd;
    if (hdd > peakHeating) {
      peakHeating = hdd;
      peakHeatingIndex = i;
    }
    if (cdd > peakCooling) {
      peakCooling = cdd;
      peakCoolingIndex = i;
    }
  });

  return {
    heating,
    cooling,
    heatingLevel: level(heating, 20, 45),
    coolingLevel: level(cooling, 15, 35),
    peakHeatingIndex,
    peakCoolingIndex,
  };
}
