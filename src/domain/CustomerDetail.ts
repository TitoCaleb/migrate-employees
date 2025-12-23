export enum CustomerDetailType {
  LEGAL = "LEGAL",
  CONTACT = "CONTACT",
  RELATED = "RELATED",
}

export enum CustomerDetailRoles {
  LEGAL_REPRESENTATIVE = "LEGAL_REPRESENTATIVE",
  SHAREHOLDER_INDIVIDUAL = "SHAREHOLDER_INDIVIDUAL",
  SHAREHOLDER_BUSINESS = "SHAREHOLDER_BUSINESS",
  DIRECTOR = "DIRECTOR",
  BENEFICIARY = "BENEFICIARY",
}

export enum IdentityDocumentType {
  DNI = "DNI",
  DCE = "DCE",
  RUC = "RUC",
  PAS = "PAS",
}

export enum PepStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
}

export enum MarriageRegime {
  JOINT = "JOINT",
  SEPARATE = "SEPARATE",
  COMMON_LAW = "COMMON_LAW",
}

export class CustomerDetail {
  id: string;

  customer: {
    id: string;
  };

  type: CustomerDetailType;

  roles?: CustomerDetailRoles[];

  name: string;

  middleName?: string;

  lastName: string;

  motherLastName: string;

  identityDocuments: {
    type: IdentityDocumentType;
    number: string;
  }[];

  email: string;

  mobile: string;

  landline?: string;

  birthday: string;

  birthCountry: string;

  nationality: string;

  residenceCountry: string;

  address: {
    street: string;
    location?: {
      level1: string;
      level2: string;
      level3: string;
    };
  };

  employment: {
    employer?: string;
    position: string;
    startYear?: string;
  };

  education: {
    profession: string;
  };

  taxes?: {
    country: string;
  };

  marriage?: {
    regime: {
      type: MarriageRegime;
    };
    spouse: {
      name: string;
      middleName?: string;
      lastName: string;
      motherLastName: string;
      identityDocument: {
        type: IdentityDocumentType;
        number: string;
      };
    };
  };

  pep?: {
    status: PepStatus;
    entity?: string;
    position?: string;
  };

  shareOwnership?: number;

  canBuy?: boolean;

  canSell?: boolean;

  isSignatory: boolean;

  metadata?: Record<string, unknown>;

  attributes: string[];

  creationDate: number;

  lastUpdate: number;

  constructor(data?: Partial<CustomerDetail>) {
    if (data) {
      Object.assign(this, data);
    }
  }
}
