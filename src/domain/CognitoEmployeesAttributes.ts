import { AttributeType } from "@aws-sdk/client-cognito-identity-provider";
import { IdentityDocumentType } from "./CustomerDetail";

export enum Country {
  PE = "PE",
}

export enum EmployeeStatus {
  ENABLED = "ENABLED",
  DISABLED = "DISABLED",
}

export enum EmployeeGroup {
  OWNER = "OWNER",
  ADMIN = "ADMIN",
  USER = "USER",
}

export abstract class CognitoEmployeeAttributes {
  id: string;

  customer: {
    id: string;
    ids: string[];
  };

  name: string;

  middleName?: string;

  lastName: string;

  motherLastName: string;

  mobile: string;

  email: string;

  country: Country;

  organization: string;

  status: EmployeeStatus;

  nextAction?: string;

  identityDocuments: {
    type: IdentityDocumentType;
    number: string;
  }[];

  roles: EmployeeGroup[];

  setCognitoAttribute(key: string, value: string) {
    const translator: { [key: string]: () => void } = {
      sub: () => {
        this.id = value;
      },
      given_name: () => {
        this.name = value;
      },
      middle_name: () => {
        this.middleName = value;
      },
      family_name: () => {
        this.lastName = value;
      },
      phone_number: () => {
        this.mobile = value;
      },
      email: () => {
        this.email = value;
      },
      "custom:motherFamilyName": () => {
        this.motherLastName = value;
      },
      "custom:country": () => {
        this.country = value as Country;
      },
      "custom:organization": () => {
        this.organization = value;
      },
      "custom:status": () => {
        this.status = value as EmployeeStatus;
      },
      "custom:nextAction": () => {
        this.nextAction = value;
      },
      "custom:documentType": () => {
        this.identityDocuments ??= [{} as any];
        this.identityDocuments[0].type = value as IdentityDocumentType;
      },
      "custom:documentNumber": () => {
        this.identityDocuments ??= [{} as any];
        this.identityDocuments[0].number = value;
      },
      "custom:customerIds": () => {
        this.customer ??= <CognitoEmployeeAttributes["customer"]>{};
        this.customer.ids = value.split(",");
      },
    };
    if (translator[key]) {
      translator[key]();
    }
  }

  withAttributes(attributes: AttributeType[]): CognitoEmployeeAttributes {
    if (attributes) {
      attributes
        .filter((attr): attr is Required<AttributeType> => Boolean(attr.Value))
        .forEach((attr) => this.setCognitoAttribute(attr.Name!, attr.Value));
    }
    return this;
  }
}
