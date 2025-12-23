import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { config } from "../config";
import { Employee } from "../domain/Employees";
import { CognitoEmployeeAttributes } from "../domain/CognitoEmployeesAttributes";
import {
  AdminGetUserCommand,
  CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";

const dynamoDbClient = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: {
    removeUndefinedValues: true,
  },
});

const cognitoClient = new CognitoIdentityProviderClient({});

export async function findEmployeesByCompany(
  request: Pick<Employee, "customer" | "employeeRoles">
): Promise<Employee[]> {
  const { Items } = await dynamoDbClient.send(
    new QueryCommand({
      TableName: `EmployeesDb${config.env}`,
      KeyConditionExpression: "#customerId = :customerId",
      ExpressionAttributeNames: { "#customerId": "customerId" },
      ExpressionAttributeValues: { ":customerId": request.customer.id },
    })
  );

  if (!Items || Items.length === 0) {
    return [];
  }

  let filteredItems = Items;
  if (request.employeeRoles && request.employeeRoles.length > 0) {
    filteredItems = Items.filter((item) => {
      if (!item.employeeRoles || !Array.isArray(item.employeeRoles)) {
        return false;
      }
      return request.employeeRoles!.some((requestedRole) =>
        item.employeeRoles.includes(requestedRole)
      );
    });
  }

  return filteredItems.map(
    (item) =>
      new Employee({
        id: item.id,
        customer: { id: item.customerId, ids: [] },
        limits: item.limits,
        creationDate: item.creationDate,
        lastUpdate: item.lastUpdate,
        name: item.name,
        middleName: item.middleName,
        lastName: item.lastName,
        motherLastName: item.motherLastName,
        identityDocuments: item.identityDocuments,
        email: item.email,
        mobile: item.mobile,
        // Campos migrados de CustomerDetail
        employeeRoles: item.employeeRoles,
        employeeType: item.employeeType,
        birthday: item.birthday,
        birthCountry: item.birthCountry,
        nationality: item.nationality,
        residenceCountry: item.residenceCountry,
        landline: item.landline,
        address: item.address,
        employment: item.employment,
        education: item.education,
        taxes: item.taxes,
        marriage: item.marriage,
        pep: item.pep,
        shareOwnership: item.shareOwnership,
        canBuy: item.canBuy,
        canSell: item.canSell,
        isSignatory: item.isSignatory,
        attachments: item.attachments,
      })
  );
}

async function findByIdInCognito(
  request: Employee
): Promise<CognitoEmployeeAttributes> {
  const { UserAttributes } = await cognitoClient.send(
    new AdminGetUserCommand({
      Username: request.id || request.email,
      UserPoolId: config.userPoolId,
    })
  );

  if (!UserAttributes) {
    throw new Error("User not found");
  }

  return new Employee().withAttributes(UserAttributes);
}

export async function findEmployee(request: Employee): Promise<Employee> {
  const cognito = await findByIdInCognito(request);

  const employee = await findEmployeesByCompany(request);

  const response = new Employee({
    ...cognito,
    ...employee,
  });

  return response;
}
