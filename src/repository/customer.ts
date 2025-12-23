import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { CustomerBusiness } from "../domain/Customer";
import { config } from "../config";

const dynamoDbClient = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: {
    removeUndefinedValues: true,
  },
});

export async function findCustomersBusiness(): Promise<CustomerBusiness[]> {
  const { Items } = await dynamoDbClient.send(
    new QueryCommand({
      TableName: `CustomersDb${config.env}`,
      IndexName: "typeIndex",
      KeyConditionExpression: "#type = :type",
      ExpressionAttributeNames: { "#type": "type" },
      ExpressionAttributeValues: {
        ":type": "BUSINESS",
      },
    })
  );

  if (!Items?.length) {
    return [];
  }

  return Items.map(
    (item) =>
      new CustomerBusiness({
        id: item.id,
        name: item.name,
      })
  );
}
