import { CognitoEmployeeAttributes } from "./CognitoEmployeesAttributes";
import {
  IdentityDocumentType,
  MarriageRegime,
  PepStatus,
} from "./CustomerDetail";

export enum EmployeeRoles {
  CONTACT = "CONTACT",
  RELATED = "RELATED",
  LEGAL_REPRESENTATIVE = "LEGAL_REPRESENTATIVE",
  SHAREHOLDER_INDIVIDUAL = "SHAREHOLDER_INDIVIDUAL",
  SHAREHOLDER_BUSINESS = "SHAREHOLDER_BUSINESS",
  DIRECTOR = "DIRECTOR",
  BENEFICIARY = "BENEFICIARY",
}

export enum EmployeeType {
  INDIVIDUAL = "INDIVIDUAL",
  BUSINESS = "BUSINESS",
}

export class Employee extends CognitoEmployeeAttributes {
  employeeRoles?: EmployeeRoles[];

  limits: {
    singleSign: {
      buy: number;
      sell: number;
    };
    doubleSign: {
      buy: number;
      sell: number;
    };
  };

  customerData?: {
    id: string;
    ruc: string;
    email: string;
  };

  password?: string;

  isBackOffice?: boolean;

  creationDate?: number;

  lastUpdate?: number;
  // Campos migrados de CustomerDetail
  birthday?: string;

  birthCountry?: string;

  nationality?: string;

  residenceCountry?: string;

  landline?: string;

  address?: {
    street: string;
    location?: {
      level1: string;
      level2: string;
      level3: string;
    };
  };

  employment?: {
    employer?: string;
    position?: string;
    startYear?: string;
  };

  education?: {
    profession?: string;
  };

  taxes?: {
    country?: string;
  };

  marriage?: {
    regime?: {
      type?: MarriageRegime;
    };
    spouse?: {
      name?: string;
      middleName?: string;
      lastName?: string;
      motherLastName?: string;
      identityDocument?: {
        type?: IdentityDocumentType;
        number?: string;
      };
    };
  };

  pep?: {
    status?: PepStatus;
    entity?: string;
    position?: string;
  };

  shareOwnership?: number;

  canBuy?: boolean;

  canSell?: boolean;

  isSignatory?: boolean;

  attachments?: {
    documentoContacto?: {
      contentType: string;
      signedUrl?: string;
      upload?: {
        url: string;
        fields: Record<string, string>;
      };
    };
  };

  fullData?: boolean;

  employeeType?: EmployeeType;

  constructor(data?: Partial<Employee>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
  }
}
