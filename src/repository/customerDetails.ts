import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { config } from "../config";
import { CustomerDetail } from "../domain/CustomerDetail";

const dynamoDbClient = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: {
    removeUndefinedValues: true,
  },
});

function unmarshall(Item: Record<string, any>) {
  return new CustomerDetail({
    customer: {
      id: Item.customerId,
    },
    ...Object.fromEntries(
      Object.entries(Item).filter(([key]) => key !== "customerId")
    ),
  });
}

export async function findByFilter(
  request: CustomerDetail
): Promise<CustomerDetail[]> {
  const { Items } = await dynamoDbClient.send(
    new QueryCommand({
      TableName: `CustomersDetailsDb${config.env}`,
      IndexName: "typeIndex",
      KeyConditionExpression: "#customerId = :customerId",
      ExpressionAttributeNames: {
        "#customerId": "customerId",
      },
      ExpressionAttributeValues: {
        ":customerId": request.customer.id,
      },
    })
  );

  if (!Items) {
    return [];
  }

  return Items.map((Item) => unmarshall(Item));
}
