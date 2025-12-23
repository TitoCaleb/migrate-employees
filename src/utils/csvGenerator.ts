import { writeFileSync } from "fs";
import { AnalyzedCustomerDetail } from "./migrationAnalyzer";

/**
 * Escapa un valor para CSV
 */
function escapeCsvValue(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  const stringValue = String(value);

  // Si contiene comas, comillas o saltos de línea, envolver en comillas y escapar comillas internas
  if (stringValue.includes(",") || stringValue.includes('"') || stringValue.includes("\n")) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
}

/**
 * Convierte un array a string para CSV
 */
function arrayToString(arr: unknown[]): string {
  if (!arr || arr.length === 0) {
    return "";
  }
  return arr.join("; ");
}

/**
 * Convierte un objeto aplanado a fila CSV
 */
function flattenCustomerDetail(detail: AnalyzedCustomerDetail): Record<string, string> {
  const firstDoc = detail.identityDocuments && detail.identityDocuments.length > 0
    ? detail.identityDocuments[0]
    : null;

  return {
    // Información del Customer
    customer_id: detail.customer?.id || "",
    customer_name: detail.customerName || "",

    // Campos básicos de CustomerDetail
    id: detail.id || "",
    type: detail.type || "",
    roles: arrayToString(detail.roles || []),
    name: detail.name || "",
    middleName: detail.middleName || "",
    lastName: detail.lastName || "",
    motherLastName: detail.motherLastName || "",
    email: detail.email || "",
    mobile: detail.mobile || "",
    landline: detail.landline || "",

    // Documentos de identidad
    identity_document_type: firstDoc?.type || "",
    identity_document_number: firstDoc?.number || "",

    // Información personal
    birthday: detail.birthday || "",
    birthCountry: detail.birthCountry || "",
    nationality: detail.nationality || "",
    residenceCountry: detail.residenceCountry || "",

    // Dirección
    address_street: detail.address?.street || "",
    address_level1: detail.address?.location?.level1 || "",
    address_level2: detail.address?.location?.level2 || "",
    address_level3: detail.address?.location?.level3 || "",

    // Empleo
    employment_employer: detail.employment?.employer || "",
    employment_position: detail.employment?.position || "",
    employment_startYear: detail.employment?.startYear || "",

    // Educación
    education_profession: detail.education?.profession || "",

    // Impuestos
    taxes_country: detail.taxes?.country || "",

    // Matrimonio
    marriage_regime: detail.marriage?.regime?.type || "",
    marriage_spouse_name: detail.marriage?.spouse?.name || "",
    marriage_spouse_middleName: detail.marriage?.spouse?.middleName || "",
    marriage_spouse_lastName: detail.marriage?.spouse?.lastName || "",
    marriage_spouse_motherLastName: detail.marriage?.spouse?.motherLastName || "",
    marriage_spouse_document_type: detail.marriage?.spouse?.identityDocument?.type || "",
    marriage_spouse_document_number: detail.marriage?.spouse?.identityDocument?.number || "",

    // PEP
    pep_status: detail.pep?.status || "",
    pep_entity: detail.pep?.entity || "",
    pep_position: detail.pep?.position || "",

    // Otros campos
    shareOwnership: detail.shareOwnership?.toString() || "",
    canBuy: detail.canBuy?.toString() || "",
    canSell: detail.canSell?.toString() || "",
    isSignatory: detail.isSignatory?.toString() || "",
    creationDate: detail.creationDate?.toString() || "",
    lastUpdate: detail.lastUpdate?.toString() || "",

    // Análisis
    es_duplicado_en_empresa: detail.duplicateInfo.isDuplicate.toString(),
    duplicados_en_empresa: arrayToString(detail.duplicateInfo.duplicateIds),
    tiene_mismo_email_en_otras_empresas: detail.crossCompanyEmailInfo.hasSameEmailInOtherCompanies.toString(),
    empresas_con_mismo_email: arrayToString(detail.crossCompanyEmailInfo.companiesWithSameEmail),
    
    // Validacion con empleados existentes
    existe_en_employees: detail.existingEmployeeInfo?.existsInEmployees?.toString() || "false",
    employee_id_existente: detail.existingEmployeeInfo?.existingEmployeeId || "",
    coincidencia_por: detail.existingEmployeeInfo?.matchType || "",
    accion_sugerida: detail.existingEmployeeInfo?.suggestedAction || "",

    campos_faltantes: arrayToString(detail.migrationReadiness.camposFaltantes),
    estado_migracion: detail.migrationReadiness.estadoMigracion,
  };
}

/**
 * Genera el CSV con todos los datos analizados
 */
export function generateCSV(
  analyzedDetails: AnalyzedCustomerDetail[],
  outputPath: string
): void {
  if (analyzedDetails.length === 0) {
    throw new Error("No hay datos para generar el CSV");
  }

  // Obtener todas las claves del primer objeto aplanado
  const firstRow = flattenCustomerDetail(analyzedDetails[0]);
  const headers = Object.keys(firstRow);

  // Crear las líneas del CSV
  const lines: string[] = [];

  // Encabezado
  lines.push(headers.map(escapeCsvValue).join(","));

  // Datos
  for (const detail of analyzedDetails) {
    const row = flattenCustomerDetail(detail);
    const values = headers.map((header) => escapeCsvValue(row[header]));
    lines.push(values.join(","));
  }

  // Escribir archivo
  const csvContent = lines.join("\n");
  writeFileSync(outputPath, csvContent, "utf-8");
}

