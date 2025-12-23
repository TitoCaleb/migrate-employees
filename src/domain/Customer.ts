export class CustomerBusiness {
  id: string;
  type: string;
  name: string;
  lineOfBusiness: string;
  email: string;
  mobile: string;
  creationDate: string;
  country: string;
  identityDocuments: string[];
  riskProfile: string;
  status: string;
  enabledFunds: string[];

  constructor(data?: Partial<CustomerBusiness>) {
    if (data) {
      Object.assign(this, data);
    }
  }
}
