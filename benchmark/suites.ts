import { dashboard } from "./dense";
import { layered } from "./layered";
import { scene, developmentFamilies, totalFamilies, variants } from "./scenes";

export const suites = {
  S1: { scene, developmentFamilies, totalFamilies, variants, folder: "benchmark" },
  S2: { scene: dashboard, developmentFamilies: 8, totalFamilies: 16, variants: 12, folder: "dense" },
  S3: { scene: layered, developmentFamilies: 8, totalFamilies: 16, variants: 22, folder: "layered" },
};
export type Suite = keyof typeof suites;
