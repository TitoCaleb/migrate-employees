import { CustomerDetail } from "../domain/CustomerDetail";
import { Employee } from "../domain/Employees";
import { CustomerBusiness } from "../domain/Customer";

export interface DuplicateInfo {
  isDuplicate: boolean;
  duplicateIds: string[];
}

export interface CrossCompanyEmailInfo {
  hasSameEmailInOtherCompanies: boolean;
  companiesWithSameEmail: string[];
}

export interface ExistingEmployeeInfo {
  existsInEmployees: boolean;
  existingEmployeeId?: string;
  matchType?: "email" | "documento" | "ambos";
  suggestedAction: "migrar" | "actualizar" | "revisar_manual" | "ignorar";
}

export interface MigrationReadiness {
  camposFaltantes: string[];
  estadoMigracion: "listo" | "requiere_revision" | "duplicado" | "existente";
}

export interface AnalyzedCustomerDetail extends CustomerDetail {
  customerName: string;
  duplicateInfo: DuplicateInfo;
  crossCompanyEmailInfo: CrossCompanyEmailInfo;
  existingEmployeeInfo: ExistingEmployeeInfo;
  migrationReadiness: MigrationReadiness;
}

/**
 * Analiza duplicados dentro de una empresa
 * Dos usuarios son duplicados si tienen el mismo email Y el mismo documento de identidad
 */
export function analyzeDuplicatesInCompany(
  customerDetails: CustomerDetail[]
): Map<string, DuplicateInfo> {
  const duplicateMap = new Map<string, DuplicateInfo>();

  // Crear un mapa de email + documento -> lista de IDs
  const emailDocMap = new Map<string, string[]>();

  for (const detail of customerDetails) {
    if (!detail.email || !detail.identityDocuments || detail.identityDocuments.length === 0) {
      continue;
    }

    // Usar el primer documento de identidad
    const firstDoc = detail.identityDocuments[0];
    const key = `${detail.email.toLowerCase()}|${firstDoc.type}|${firstDoc.number}`;

    if (!emailDocMap.has(key)) {
      emailDocMap.set(key, []);
    }
    emailDocMap.get(key)!.push(detail.id);
  }

  // Identificar duplicados (más de un ID con la misma clave)
  for (const [key, ids] of emailDocMap.entries()) {
    if (ids.length > 1) {
      // Todos estos IDs son duplicados entre sí
      for (const id of ids) {
        duplicateMap.set(id, {
          isDuplicate: true,
          duplicateIds: ids.filter((otherId) => otherId !== id),
        });
      }
    } else {
      // No es duplicado
      duplicateMap.set(ids[0], {
        isDuplicate: false,
        duplicateIds: [],
      });
    }
  }

  // Asegurar que todos los detalles tengan entrada en el mapa
  for (const detail of customerDetails) {
    if (!duplicateMap.has(detail.id)) {
      duplicateMap.set(detail.id, {
        isDuplicate: false,
        duplicateIds: [],
      });
    }
  }

  return duplicateMap;
}

/**
 * Analiza emails que aparecen en múltiples empresas
 */
export function analyzeCrossCompanyEmails(
  allCustomerDetails: Array<{ customerDetail: CustomerDetail; customerId: string; customerName: string }>
): Map<string, CrossCompanyEmailInfo> {
  const emailToCompaniesMap = new Map<string, Set<string>>();
  const emailToCustomerDetailsMap = new Map<string, Array<{ customerId: string; customerName: string }>>();

  // Agrupar por email
  for (const { customerDetail, customerId, customerName } of allCustomerDetails) {
    if (!customerDetail.email) {
      continue;
    }

    const email = customerDetail.email.toLowerCase();

    if (!emailToCompaniesMap.has(email)) {
      emailToCompaniesMap.set(email, new Set());
      emailToCustomerDetailsMap.set(email, []);
    }

    emailToCompaniesMap.get(email)!.add(customerId);
    emailToCustomerDetailsMap.get(email)!.push({ customerId, customerName });
  }

  // Crear mapa de resultados por CustomerDetail ID
  const resultMap = new Map<string, CrossCompanyEmailInfo>();

  for (const { customerDetail, customerId } of allCustomerDetails) {
    if (!customerDetail.email) {
      resultMap.set(customerDetail.id, {
        hasSameEmailInOtherCompanies: false,
        companiesWithSameEmail: [],
      });
      continue;
    }

    const email = customerDetail.email.toLowerCase();
    const companies = emailToCompaniesMap.get(email);

    if (companies && companies.size > 1) {
      // El email aparece en múltiples empresas
      const otherCompanies = Array.from(companies).filter((id) => id !== customerId);
      resultMap.set(customerDetail.id, {
        hasSameEmailInOtherCompanies: otherCompanies.length > 0,
        companiesWithSameEmail: otherCompanies,
      });
    } else {
      resultMap.set(customerDetail.id, {
        hasSameEmailInOtherCompanies: false,
        companiesWithSameEmail: [],
      });
    }
  }

  return resultMap;
}

/**
 * Analiza si el CustomerDetail ya existe en la lista de empleados
 */
export function analyzeExistingEmployees(
  customerDetails: CustomerDetail[],
  existingEmployees: Employee[]
): Map<string, ExistingEmployeeInfo> {
  const resultMap = new Map<string, ExistingEmployeeInfo>();

  // Mapas para búsqueda rápida de empleados
  const employeeByEmail = new Map<string, Employee>();
  const employeeByDoc = new Map<string, Employee>();

  for (const employee of existingEmployees) {
    if (employee.email) {
      employeeByEmail.set(employee.email.toLowerCase(), employee);
    }
    if (employee.identityDocuments && employee.identityDocuments.length > 0) {
      const doc = employee.identityDocuments[0];
      const key = `${doc.type}|${doc.number}`;
      employeeByDoc.set(key, employee);
    }
  }

  for (const detail of customerDetails) {
    let existsInEmployees = false;
    let existingEmployeeId: string | undefined;
    let matchType: "email" | "documento" | "ambos" | undefined;
    let suggestedAction: "migrar" | "actualizar" | "revisar_manual" | "ignorar" = "migrar";

    const email = detail.email?.toLowerCase();
    const doc = detail.identityDocuments?.[0];
    const docKey = doc ? `${doc.type}|${doc.number}` : undefined;

    const matchByEmail = email ? employeeByEmail.get(email) : undefined;
    const matchByDoc = docKey ? employeeByDoc.get(docKey) : undefined;

    if (matchByEmail && matchByDoc) {
      // Coincide por ambos
      if (matchByEmail.id === matchByDoc.id) {
        existsInEmployees = true;
        existingEmployeeId = matchByEmail.id;
        matchType = "ambos";
        suggestedAction = "actualizar"; // O "ignorar" si no queremos actualizar
      } else {
        // Conflicto: Email coincide con uno, Doc coincide con otro
        existsInEmployees = true;
        matchType = "ambos"; // Técnicamente ambos coinciden pero con distintos usuarios
        suggestedAction = "revisar_manual";
      }
    } else if (matchByEmail) {
      existsInEmployees = true;
      existingEmployeeId = matchByEmail.id;
      matchType = "email";
      suggestedAction = "actualizar"; // Asumimos que es el mismo usuario
    } else if (matchByDoc) {
      existsInEmployees = true;
      existingEmployeeId = matchByDoc.id;
      matchType = "documento";
      // Si el email es diferente pero el documento es igual, cuidado.
      // Podría ser un cambio de email, o un error.
      suggestedAction = "revisar_manual";
    } else {
      existsInEmployees = false;
      suggestedAction = "migrar";
    }

    resultMap.set(detail.id, {
      existsInEmployees,
      existingEmployeeId,
      matchType,
      suggestedAction,
    });
  }

  return resultMap;
}

/**
 * Valida si un CustomerDetail está listo para migrar
 */
export function validateMigrationReadiness(
  customerDetail: CustomerDetail,
  isDuplicate: boolean,
  existingInfo?: ExistingEmployeeInfo
): MigrationReadiness {
  const camposFaltantes: string[] = [];

  // Campos requeridos básicos
  if (!customerDetail.id) camposFaltantes.push("id");
  if (!customerDetail.customer?.id) camposFaltantes.push("customer.id");
  if (!customerDetail.name) camposFaltantes.push("name");
  if (!customerDetail.lastName) camposFaltantes.push("lastName");
  if (!customerDetail.motherLastName) camposFaltantes.push("motherLastName");
  if (!customerDetail.email) camposFaltantes.push("email");
  if (!customerDetail.mobile) camposFaltantes.push("mobile");
  if (!customerDetail.identityDocuments || customerDetail.identityDocuments.length === 0) {
    camposFaltantes.push("identityDocuments");
  }
  if (!customerDetail.birthday) camposFaltantes.push("birthday");
  if (!customerDetail.birthCountry) camposFaltantes.push("birthCountry");
  if (!customerDetail.nationality) camposFaltantes.push("nationality");
  if (!customerDetail.residenceCountry) camposFaltantes.push("residenceCountry");
  if (!customerDetail.address?.street) camposFaltantes.push("address.street");
  if (!customerDetail.employment?.position) camposFaltantes.push("employment.position");
  if (!customerDetail.education?.profession) camposFaltantes.push("education.profession");
  if (customerDetail.isSignatory === undefined) camposFaltantes.push("isSignatory");

  // Determinar estado
  let estadoMigracion: "listo" | "requiere_revision" | "duplicado" | "existente";

  if (existingInfo?.existsInEmployees) {
    estadoMigracion = "existente";
    if (existingInfo.suggestedAction === "revisar_manual") {
      estadoMigracion = "requiere_revision";
    }
  } else if (isDuplicate) {
    estadoMigracion = "duplicado";
  } else if (camposFaltantes.length > 0) {
    estadoMigracion = "requiere_revision";
  } else {
    estadoMigracion = "listo";
  }

  return {
    camposFaltantes,
    estadoMigracion,
  };
}
