import { findCustomersBusiness } from "../repository/customer";
import { findByFilter } from "../repository/customerDetails";
import { findEmployeesByCompany } from "../repository/employees";
import { CustomerDetail } from "../domain/CustomerDetail";
import { Employee } from "../domain/Employees";
import {
  analyzeDuplicatesInCompany,
  analyzeCrossCompanyEmails,
  analyzeExistingEmployees,
  validateMigrationReadiness,
  AnalyzedCustomerDetail,
  ExistingEmployeeInfo,
} from "../utils/migrationAnalyzer";
import { generateCSV } from "../utils/csvGenerator";
import { INFO, DONE, ERR, WARN } from "../utils/customLogs";
import { join } from "path";
import { mkdirSync } from "fs";

interface CustomerDetailWithCompany {
  customerDetail: CustomerDetail;
  customerId: string;
  customerName: string;
}

/**
 * Genera el reporte pre-migración de CustomerDetail a Employee
 */
export async function generatePreMigrationReport(): Promise<void> {
  try {
    console.log(INFO, "Iniciando generación de reporte pre-migración...");

    const targetCustomerId = process.env.CUSTOMER_ID;
    if (targetCustomerId) {
      console.log(
        INFO,
        `Filtro activado: Procesando solo empresa ${targetCustomerId}`
      );
    }

    // 1. Obtener todos los CustomerBusiness
    console.log(INFO, "Obteniendo empresas...");
    let customerBusinesses = await findCustomersBusiness();

    if (targetCustomerId) {
      customerBusinesses = customerBusinesses.filter(
        (c) => c.id === targetCustomerId
      );
      if (customerBusinesses.length === 0) {
        console.log(
          WARN,
          `No se encontró ninguna empresa con ID ${targetCustomerId}`
        );
        return;
      }
    }
    console.log(DONE, `Se procesarán ${customerBusinesses.length} empresas`);

    // 2. Obtener CustomerDetails y Employees existentes
    console.log(INFO, "Obteniendo datos (CustomerDetails y Employees)...");
    const allCustomerDetailsWithCompany: CustomerDetailWithCompany[] = [];
    const existingEmployeesByCompany = new Map<string, Employee[]>();

    for (let i = 0; i < customerBusinesses.length; i++) {
      const customer = customerBusinesses[i];
      console.log(
        INFO,
        `Procesando empresa ${i + 1}/${customerBusinesses.length}: ${
          customer.name
        } (${customer.id})`
      );

      // Obtener CustomerDetails
      try {
        const customerDetails = await findByFilter({
          customer: {
            id: customer.id,
          },
        } as CustomerDetail);

        for (const detail of customerDetails) {
          allCustomerDetailsWithCompany.push({
            customerDetail: detail,
            customerId: customer.id,
            customerName: customer.name,
          });
        }

        console.log(
          DONE,
          `  → ${customerDetails.length} CustomerDetails encontrados`
        );
      } catch (error) {
        console.log(
          ERR,
          `  → Error al obtener CustomerDetails para ${customer.name}: ${error}`
        );
      }

      // Obtener Employees existentes
      try {
        const existingEmployees = await findEmployeesByCompany({
          customer: { id: customer.id, ids: [] },
        });
        existingEmployeesByCompany.set(customer.id, existingEmployees);
        console.log(
          DONE,
          `  → ${existingEmployees.length} Employees existentes encontrados`
        );
      } catch (error) {
        console.log(
          WARN,
          `  → No se pudieron obtener Employees para ${customer.name}: ${error}`
        );
        existingEmployeesByCompany.set(customer.id, []);
      }
    }

    console.log(
      DONE,
      `Total de CustomerDetails obtenidos: ${allCustomerDetailsWithCompany.length}`
    );

    if (allCustomerDetailsWithCompany.length === 0) {
      console.log(
        WARN,
        "No se encontraron CustomerDetails. El reporte estará vacío."
      );
      return;
    }

    // Agrupar detalles por empresa para análisis posteriores
    const detailsByCompany = new Map<string, CustomerDetail[]>();
    for (const {
      customerDetail,
      customerId,
    } of allCustomerDetailsWithCompany) {
      if (!detailsByCompany.has(customerId)) {
        detailsByCompany.set(customerId, []);
      }
      detailsByCompany.get(customerId)!.push(customerDetail);
    }

    // 3. Analizar duplicados dentro de cada empresa
    console.log(INFO, "Analizando duplicados dentro de cada empresa...");
    const duplicateMapsByCompany = new Map<
      string,
      Map<string, { isDuplicate: boolean; duplicateIds: string[] }>
    >();

    for (const [customerId, details] of detailsByCompany.entries()) {
      const duplicateMap = analyzeDuplicatesInCompany(details);
      duplicateMapsByCompany.set(customerId, duplicateMap);
    }

    const totalDuplicates = Array.from(duplicateMapsByCompany.values()).reduce(
      (sum, map) =>
        sum +
        Array.from(map.values()).filter((info) => info.isDuplicate).length,
      0
    );
    console.log(DONE, `Duplicados internos encontrados: ${totalDuplicates}`);

    // 4. Analizar existencia en Employees
    console.log(INFO, "Analizando existencia en empleados actuales...");
    const existingEmployeeInfoMapsByCompany = new Map<
      string,
      Map<string, ExistingEmployeeInfo>
    >();

    for (const [customerId, details] of detailsByCompany.entries()) {
      const existingEmployees =
        existingEmployeesByCompany.get(customerId) || [];
      const infoMap = analyzeExistingEmployees(details, existingEmployees);
      existingEmployeeInfoMapsByCompany.set(customerId, infoMap);
    }

    const totalExisting = Array.from(
      existingEmployeeInfoMapsByCompany.values()
    ).reduce(
      (sum, map) =>
        sum +
        Array.from(map.values()).filter((info) => info.existsInEmployees)
          .length,
      0
    );
    console.log(
      DONE,
      `Coincidencias con empleados existentes encontradas: ${totalExisting}`
    );

    // 5. Analizar emails cruzados entre empresas (solo si procesamos más de una empresa o contra el total)
    // Nota: Si filtramos por una empresa, esto solo detectará duplicados dentro de esa empresa (que ya se cubrió)
    // o requeriría cargar todos los datos de todas las empresas.
    // Asumiremos que analizamos sobre el conjunto de datos cargado.
    console.log(INFO, "Analizando emails cruzados entre empresas cargadas...");
    const crossCompanyEmailMap = analyzeCrossCompanyEmails(
      allCustomerDetailsWithCompany
    );

    // 6. Validar preparación y consolidar datos
    console.log(INFO, "Consolidando análisis y validando...");
    const analyzedDetails: AnalyzedCustomerDetail[] = [];

    for (const {
      customerDetail,
      customerId,
      customerName,
    } of allCustomerDetailsWithCompany) {
      // Duplicados
      const duplicateMap = duplicateMapsByCompany.get(customerId);
      const duplicateInfo = duplicateMap?.get(customerDetail.id) || {
        isDuplicate: false,
        duplicateIds: [],
      };

      // Emails cruzados
      const crossCompanyEmailInfo = crossCompanyEmailMap.get(
        customerDetail.id
      ) || {
        hasSameEmailInOtherCompanies: false,
        companiesWithSameEmail: [],
      };

      // Existencia en Employees
      const existingInfoMap = existingEmployeeInfoMapsByCompany.get(customerId);
      const existingEmployeeInfo = existingInfoMap?.get(customerDetail.id) || {
        existsInEmployees: false,
        suggestedAction: "migrar",
      };

      // Validación final
      const migrationReadiness = validateMigrationReadiness(
        customerDetail,
        duplicateInfo.isDuplicate,
        existingEmployeeInfo
      );

      analyzedDetails.push({
        ...customerDetail,
        customerName,
        duplicateInfo,
        crossCompanyEmailInfo,
        existingEmployeeInfo,
        migrationReadiness,
      });
    }

    // Estadísticas finales
    const stats = {
      total: analyzedDetails.length,
      listos: analyzedDetails.filter(
        (d) => d.migrationReadiness.estadoMigracion === "listo"
      ).length,
      requiereRevision: analyzedDetails.filter(
        (d) => d.migrationReadiness.estadoMigracion === "requiere_revision"
      ).length,
      duplicados: analyzedDetails.filter(
        (d) => d.migrationReadiness.estadoMigracion === "duplicado"
      ).length,
      existentes: analyzedDetails.filter(
        (d) => d.migrationReadiness.estadoMigracion === "existente"
      ).length,
    };

    console.log(DONE, "Análisis completado. Estadísticas:");
    console.log(`  Total procesado: ${stats.total}`);
    console.log(`  Listos para migrar (nuevos): ${stats.listos}`);
    console.log(`  Ya existentes en Employees: ${stats.existentes}`);
    console.log(`  Duplicados internos: ${stats.duplicados}`);
    console.log(`  Requieren revisión manual: ${stats.requiereRevision}`);

    // 7. Generar CSV
    console.log(INFO, "Generando archivo CSV...");
    const timestamp = Date.now();
    const filterSuffix = targetCustomerId ? `-${targetCustomerId}` : "";
    const outputPath = join(
      process.cwd(),
      "reports",
      `pre-migration-report${filterSuffix}-${timestamp}.csv`
    );

    try {
      mkdirSync(join(process.cwd(), "reports"), { recursive: true });
    } catch (error) {
      // Ignorar error si ya existe
    }

    generateCSV(analyzedDetails, outputPath);
    console.log(DONE, `Reporte generado: ${outputPath}`);
  } catch (error) {
    console.log(ERR, `Error fatal: ${error}`);
    throw error;
  }
}
