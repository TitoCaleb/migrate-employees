import { findCustomersBusiness } from "../repository/customer";
import { findByFilter } from "../repository/customerDetails";
import { findEmployeesByCompany } from "../repository/employees";
import {
  CustomerDetail,
  CustomerDetailType,
  CustomerDetailRoles,
} from "../domain/CustomerDetail";
import { Employee, EmployeeRoles, EmployeeType } from "../domain/Employees";
import { INFO, DONE, ERR, WARN } from "../utils/customLogs";
import { join } from "path";
import { mkdirSync, writeFileSync } from "fs";

interface MigrationEntry {
  data: Partial<Employee>;
  from: string[];
  existingEmployeeId?: string;
}

interface CompanyMigrationData {
  customerId: string;
  customerName: string;
  employees: {
    create: MigrationEntry[];
    update: MigrationEntry[];
  };
}

interface MigrationOutput {
  summary: {
    totalProcessed: number;
    toCreate: number;
    toUpdate: number;
  };
  companies: CompanyMigrationData[];
}

/**
 * Mapea roles de CustomerDetail a EmployeeRoles
 */
function mapRoles(detail: CustomerDetail): EmployeeRoles[] {
  const roles = new Set<EmployeeRoles>();

  // Mapear Tipo
  if (detail.type === CustomerDetailType.CONTACT) {
    roles.add(EmployeeRoles.CONTACT);
  } else if (detail.type === CustomerDetailType.RELATED) {
    roles.add(EmployeeRoles.RELATED);
  }

  // Mapear Roles explícitos
  if (detail.roles) {
    for (const role of detail.roles) {
      // Asumimos que los nombres coinciden, ya que los enums son compatibles en nombres
      if (role in EmployeeRoles) {
        roles.add(role as unknown as EmployeeRoles);
      }
    }
  }

  return Array.from(roles);
}

/**
 * Genera el JSON de datos para migración
 */
export async function prepareMigrationData(): Promise<void> {
  try {
    console.log(INFO, "Iniciando preparación de datos para migración...");

    const targetCustomerId = process.env.CUSTOMER_ID;
    if (targetCustomerId) {
      console.log(
        INFO,
        `Filtro activado: Procesando solo empresa ${targetCustomerId}`
      );
    }

    // 1. Obtener empresas
    let customerBusinesses = await findCustomersBusiness();
    if (targetCustomerId) {
      customerBusinesses = customerBusinesses.filter(
        (c) => c.id === targetCustomerId
      );
      if (customerBusinesses.length === 0) {
        console.log(WARN, `No se encontró empresa con ID ${targetCustomerId}`);
        return;
      }
    }

    const output: MigrationOutput = {
      summary: { totalProcessed: 0, toCreate: 0, toUpdate: 0 },
      companies: [],
    };

    for (let i = 0; i < customerBusinesses.length; i++) {
      const customer = customerBusinesses[i];
      console.log(INFO, `Procesando ${customer.name} (${customer.id})...`);

      // Obtener datos
      const customerDetails = await findByFilter({
        customer: { id: customer.id },
      } as CustomerDetail);
      let existingEmployees: Employee[] = [];
      try {
        existingEmployees = await findEmployeesByCompany({
          customer: { id: customer.id, ids: [] },
        });
      } catch (e) {
        console.log(
          WARN,
          "Error obteniendo empleados existentes, asumiendo 0."
        );
      }

      // 1. Agrupar CustomerDetails (Deduplicación interna)
      const groupedDetails = new Map<
        string,
        { details: CustomerDetail[]; key: string }
      >();

      for (const detail of customerDetails) {
        if (!detail.email || !detail.identityDocuments?.[0]) continue;
        const doc = detail.identityDocuments[0];
        const key = `${detail.email.toLowerCase()}|${doc.type}|${doc.number}`;

        if (!groupedDetails.has(key)) {
          groupedDetails.set(key, { details: [], key });
        }
        groupedDetails.get(key)!.details.push(detail);
      }

      const createEntries: MigrationEntry[] = [];
      const updateEntries: MigrationEntry[] = [];

      // 2. Procesar grupos y comparar con Employee
      for (const { details, key } of groupedDetails.values()) {
        const primaryDetail = details[0]; // Tomamos el primero como base para datos personales
        const allRoles = new Set<EmployeeRoles>();
        const fromIds = details.map((d) => d.id);

        // Unificar roles de todos los duplicados
        for (const detail of details) {
          const roles = mapRoles(detail);
          roles.forEach((r) => allRoles.add(r));
        }

        // Buscar si ya existe en Employee
        const existingEmployee = existingEmployees.find((emp) => {
          if (!emp.email || !emp.identityDocuments?.[0]) return false;
          const empDoc = emp.identityDocuments[0];
          const empKey = `${emp.email.toLowerCase()}|${empDoc.type}|${
            empDoc.number
          }`;
          return empKey === key;
        });

        // Construir objeto Employee base
        const employeeData: Partial<Employee> = {
          name: primaryDetail.name,
          middleName: primaryDetail.middleName,
          lastName: primaryDetail.lastName,
          motherLastName: primaryDetail.motherLastName,
          email: primaryDetail.email,
          mobile: primaryDetail.mobile,
          identityDocuments: primaryDetail.identityDocuments,
          // Campos adicionales
          birthday: primaryDetail.birthday,
          birthCountry: primaryDetail.birthCountry,
          nationality: primaryDetail.nationality,
          residenceCountry: primaryDetail.residenceCountry,
          address: primaryDetail.address,
          employment: primaryDetail.employment,
          education: primaryDetail.education,
          taxes: primaryDetail.taxes,
          marriage: primaryDetail.marriage,
          pep: primaryDetail.pep,
          shareOwnership: primaryDetail.shareOwnership,
          canBuy: primaryDetail.canBuy,
          canSell: primaryDetail.canSell,
          isSignatory: primaryDetail.isSignatory,

          customerData: {
            id: customer.id,
            ruc: "", // No disponible en CustomerDetail directamente, requiere mapeo adicional si es necesario
            email: primaryDetail.email,
          },
          employeeType: EmployeeType.INDIVIDUAL, // Default
        };

        if (existingEmployee) {
          // UPDATE
          // Fusionar roles existentes con nuevos
          if (existingEmployee.employeeRoles) {
            existingEmployee.employeeRoles.forEach((r) => allRoles.add(r));
          }

          employeeData.employeeRoles = Array.from(allRoles);

          updateEntries.push({
            data: employeeData,
            existingEmployeeId: existingEmployee.id,
            from: fromIds,
          });
        } else {
          // CREATE
          employeeData.employeeRoles = Array.from(allRoles);

          createEntries.push({
            data: employeeData,
            from: fromIds,
          });
        }
      }

      output.companies.push({
        customerId: customer.id,
        customerName: customer.name,
        employees: {
          create: createEntries,
          update: updateEntries,
        },
      });

      output.summary.totalProcessed += customerDetails.length;
      output.summary.toCreate += createEntries.length;
      output.summary.toUpdate += updateEntries.length;

      console.log(
        DONE,
        `  -> Create: ${createEntries.length}, Update: ${updateEntries.length}`
      );
    }

    // Guardar JSON
    const timestamp = Date.now();
    const filterSuffix = targetCustomerId ? `-${targetCustomerId}` : "";
    const outputPath = join(
      process.cwd(),
      "reports",
      `migration-data${filterSuffix}-${timestamp}.json`
    );

    try {
      mkdirSync(join(process.cwd(), "reports"), { recursive: true });
    } catch (e) {}

    writeFileSync(outputPath, JSON.stringify(output, null, 2), "utf-8");
    console.log(DONE, `Archivo de datos generado en: ${outputPath}`);
    console.log(
      INFO,
      `Resumen: ${output.summary.toCreate} para crear, ${output.summary.toUpdate} para actualizar.`
    );
  } catch (error) {
    console.log(ERR, `Error: ${error}`);
    throw error;
  }
}
