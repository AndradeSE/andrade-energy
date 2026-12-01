import "dotenv/config";
import { checkNeonProductionSchema, snapshotFailureReason, synchronizeNeonProduction } from "../config/neonSnapshotRuntime";

const optional = process.argv.includes("--if-configured");
const enabled = process.env.NEON_SNAPSHOT_ENABLED === "true" && process.env.NEON_RECOVERY_READ_ONLY !== "true";

const checkSchema = process.argv.includes("--check-schema");
const run = checkSchema ? checkNeonProductionSchema : synchronizeNeonProduction;
if (!optional || enabled) run(process.env).then(result => {
  console.log(checkSchema ? "Esquema Neon Production compatível" : "Resultado da sincronização Neon Production", result);
}).catch(error => {
  console.error("Sincronização Neon Production falhou:", snapshotFailureReason(error));
  process.exitCode = 1;
});
