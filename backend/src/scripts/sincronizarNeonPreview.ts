import "dotenv/config";
import { checkNeonPreviewSchema, snapshotFailureReason, synchronizeNeonPreview } from "../config/neonSnapshotRuntime";

const optional = process.argv.includes("--if-configured");
const enabled = process.env.NEON_SNAPSHOT_ENABLED === "true";

const checkSchema = process.argv.includes("--check-schema");
const run = checkSchema ? checkNeonPreviewSchema : synchronizeNeonPreview;
if (!optional || enabled) run(process.env).then(result => {
  console.log(checkSchema ? "Esquema Neon Preview compatível" : "Resultado da sincronização Neon Preview", result);
}).catch(error => {
  console.error("Sincronização Neon Preview falhou:", snapshotFailureReason(error));
  process.exitCode = 1;
});
