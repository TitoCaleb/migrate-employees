import { prepareMigrationData } from "./scripts/prepareMigrationData";

async function main() {
  await prepareMigrationData();
}

main().catch((error) => {
  console.error("Error fatal:", error);
  process.exit(1);
});
